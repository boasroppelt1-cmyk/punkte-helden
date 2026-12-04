import type { AppData, Entry, IconImage, Kid, PlanChange, RewardRecord, Settings, Task, Timetable } from '../types';
import { defaultSettings } from './defaults';
import type { Repo, SyncState } from './repo';

// Minimal-Typen für den Claude-Datenspeicher (db-Capability)
type Snap = { id: string; exists: boolean; data(): any; metadata: { fromCache: boolean; hasPendingWrites: boolean } };
type QSnap = { docs: Snap[]; metadata: { fromCache: boolean } };
type DocRef = { set(d: object): Promise<void>; delete(): Promise<void>; onSnapshot(n: (s: Snap) => void, e?: (err: any) => void): () => void };
type CollRef = { doc(id: string): DocRef; get(): Promise<QSnap>; onSnapshot(n: (s: QSnap) => void, e?: (err: any) => void): () => void };
export type ClaudeDB = { doc(p: string): DocRef; collection(p: string): CollRef };

type Coll = 'kids' | 'tasks' | 'entries' | 'rewards' | 'icons' | 'timetables' | 'changes';
const COLLS: Coll[] = ['kids', 'tasks', 'entries', 'rewards', 'icons', 'timetables', 'changes'];
const clean = <T extends object>(o: T): T => JSON.parse(JSON.stringify(o));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Speicher im Claude-Artifact-Datenspeicher: Sammlungen kids/tasks/entries + Dokument meta/settings.
 * Alle Geräte, die das Artifact geöffnet haben, sehen Änderungen live.
 */
export class ClaudeDbRepo implements Repo {
  kind = 'claude' as const;
  private data: AppData = { kids: [], tasks: [], entries: [], rewards: [], icons: [], timetables: [], changes: [], settings: { ...defaultSettings } };
  private loaded = new Set<string>();
  private listeners = new Set<(d: AppData) => void>();
  private statusListeners = new Set<(s: SyncState, detail?: string) => void>();
  private status: SyncState = 'verbinde';
  private detail?: string;
  private unsubs: Array<() => void> = [];
  private seeded = false;
  private timer: number;

  constructor(private db: ClaudeDB, private seed: AppData) {
    this.timer = window.setTimeout(() => this.setStatus('offline', 'Datenspeicher noch nicht erreichbar'), 10_000);
    this.listen();
  }

  private setStatus(s: SyncState, detail?: string) {
    this.status = s;
    this.detail = detail;
    this.statusListeners.forEach((l) => l(s, detail));
  }

  private emit() {
    if (this.loaded.size < 6) return;
    const d = { ...this.data };
    this.listeners.forEach((l) => l(d));
  }

  private onErr = (e: any) => {
    clearTimeout(this.timer);
    this.setStatus('fehler', e?.code ?? String(e));
  };

  private listen() {
    COLLS.forEach((c) => {
      this.unsubs.push(
        this.db.collection(c).onSnapshot((snap) => {
          (this.data as any)[c] = snap.docs.map((x) => x.data());
          this.loaded.add(c);
          if (c === 'entries') {
            if (!snap.metadata.fromCache) clearTimeout(this.timer);
            this.setStatus(snap.metadata.fromCache ? 'offline' : 'verbunden');
          }
          this.emit();
        }, this.onErr),
      );
    });
    this.unsubs.push(
      this.db.doc('meta/settings').onSnapshot((snap) => {
        if (!snap.exists) {
          if (!snap.metadata.fromCache && !this.seeded) {
            // Leerer Speicher: Startdaten (bzw. Daten dieses Geräts) hochladen
            this.seeded = true;
            this.replaceAll(this.seed);
          }
          this.data.settings = { ...this.seed.settings };
        } else {
          this.data.settings = { ...defaultSettings, ...(snap.data() as Settings) };
        }
        this.loaded.add('settings');
        this.emit();
      }, this.onErr),
    );
  }

  subscribe(cb: (d: AppData) => void) {
    this.listeners.add(cb);
    if (this.loaded.size >= 6) cb({ ...this.data });
    return () => void this.listeners.delete(cb);
  }
  onStatus(cb: (s: SyncState, detail?: string) => void) {
    this.statusListeners.add(cb);
    cb(this.status, this.detail);
    return () => void this.statusListeners.delete(cb);
  }

  /** Schreiben mit einem Wiederholungsversuch bei kurzzeitigen Störungen */
  private async write(fn: () => Promise<void>) {
    try {
      await fn();
    } catch (e: any) {
      if (e?.code === 'unavailable' || e?.code === 'resource_exhausted') {
        await sleep(600 + Math.random() * 900);
        try {
          await fn();
          return;
        } catch (e2: any) {
          e = e2;
        }
      }
      this.setStatus('fehler', e?.code === 'invalid_argument' ? 'Keine Schreibrechte – bitte mit dem Konto des Besitzers anmelden' : e?.code ?? String(e));
    }
  }

  private put(c: Coll, o: { id: string }) {
    return this.write(() => this.db.collection(c).doc(o.id).set(clean(o)));
  }
  putEntry(e: Entry) {
    return this.put('entries', e);
  }
  putTask(t: Task) {
    return this.put('tasks', t);
  }
  putIcon(i: IconImage) {
    return this.put('icons', i);
  }
  putReward(r: RewardRecord) {
    return this.put('rewards', r);
  }
  putKid(k: Kid) {
    return this.put('kids', k);
  }
  deleteReward(id: string) {
    return this.write(() => this.db.collection('rewards').doc(id).delete());
  }
  deleteKid(id: string) {
    return this.write(() => this.db.collection('kids').doc(id).delete());
  }
  deleteTask(id: string) {
    return this.write(() => this.db.collection('tasks').doc(id).delete());
  }
  putTimetable(t: Timetable) {
    return this.put('timetables', t);
  }
  putChange(c: PlanChange) {
    return this.put('changes', c);
  }
  deleteChange(id: string) {
    return this.write(() => this.db.collection('changes').doc(id).delete());
  }
  putSettings(s: Settings) {
    return this.write(() => this.db.doc('meta/settings').set(clean(s)));
  }

  async replaceAll(d: AppData) {
    const jobs: Array<() => Promise<void>> = [];
    for (const c of ['kids', 'tasks', 'entries', 'timetables', 'changes'] as Coll[]) {
      const list = ((d[c] ?? []) as { id: string }[]);
      const keep = new Set(list.map((x) => x.id));
      try {
        const existing = await this.db.collection(c).get();
        existing.docs.forEach((x) => {
          if (!keep.has(x.id)) jobs.push(() => this.db.collection(c).doc(x.id).delete());
        });
      } catch {
        /* ignorieren – nur überschreiben */
      }
      list.forEach((x) => jobs.push(() => this.db.collection(c).doc(x.id).set(clean(x))));
    }
    // Einstellungen zuletzt: markiert den Speicher als "eingerichtet"
    // In kleinen Gruppen schreiben, um das Schreib-Budget nicht zu sprengen
    for (let i = 0; i < jobs.length; i += 5) {
      await Promise.all(jobs.slice(i, i + 5).map((j) => this.write(j)));
    }
    await this.write(() => this.db.doc('meta/settings').set(clean(d.settings)));
  }

  dispose() {
    clearTimeout(this.timer);
    this.unsubs.forEach((u) => u());
    this.listeners.clear();
    this.statusListeners.clear();
  }
}
