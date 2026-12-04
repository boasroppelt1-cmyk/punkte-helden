import { initializeApp, deleteApp, type FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  collection,
  doc,
  onSnapshot,
  setDoc,
  deleteDoc,
  writeBatch,
  getDocs,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import type { AppData, Entry, IconImage, Kid, PlanChange, RewardRecord, Settings, Task, Timetable } from '../types';
import { defaultSettings } from './defaults';
import type { FirebaseSetup, Repo, SyncState } from './repo';

type Coll = 'kids' | 'tasks' | 'entries' | 'rewards' | 'icons' | 'timetables' | 'changes';
const COLLS: Coll[] = ['kids', 'tasks', 'entries', 'rewards', 'icons', 'timetables', 'changes'];

/** Entfernt undefined-Felder (Firestore mag die nicht). */
const clean = <T extends object>(o: T): T => JSON.parse(JSON.stringify(o));

/**
 * Firestore-Speicher unter families/{familyCode}/...
 * Offline-Cache (IndexedDB) ist aktiv: Schreiben geht auch offline und wird später synchronisiert.
 */
export class FirebaseRepo implements Repo {
  kind = 'firebase' as const;
  private app: FirebaseApp;
  private db: Firestore;
  private base: string;
  private data: AppData = { kids: [], tasks: [], entries: [], rewards: [], icons: [], timetables: [], changes: [], settings: { ...defaultSettings } };
  private loaded = new Set<string>();
  private listeners = new Set<(d: AppData) => void>();
  private statusListeners = new Set<(s: SyncState, detail?: string) => void>();
  private status: SyncState = 'verbinde';
  private detail?: string;
  private unsubs: Unsubscribe[] = [];
  private seeded = false;

  constructor(setup: FirebaseSetup, private seed: AppData) {
    this.app = initializeApp(setup.config, 'punkte-' + Date.now());
    this.db = initializeFirestore(this.app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
    this.base = `families/${setup.familyCode.trim().toLowerCase()}`;
    signInAnonymously(getAuth(this.app))
      .then(() => this.listen())
      .catch((e) => this.setStatus('fehler', 'Anmeldung fehlgeschlagen: ' + (e?.code ?? e)));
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

  private listen() {
    const onErr = (e: Error & { code?: string }) => this.setStatus('fehler', e.code ?? e.message);
    COLLS.forEach((c) => {
      this.unsubs.push(
        onSnapshot(
          collection(this.db, this.base, c),
          { includeMetadataChanges: true },
          (snap) => {
            (this.data as any)[c] = snap.docs.map((x) => x.data());
            this.loaded.add(c);
            if (c === 'entries') this.setStatus(snap.metadata.fromCache ? 'offline' : 'verbunden');
            this.emit();
          },
          onErr,
        ),
      );
    });
    this.unsubs.push(
      onSnapshot(
        doc(this.db, this.base, 'meta', 'settings'),
        { includeMetadataChanges: true },
        (snap) => {
          if (!snap.exists()) {
            if (!snap.metadata.fromCache && !this.seeded) {
              // Neue Familie: lokale Daten hochladen
              this.seeded = true;
              this.replaceAll(this.seed);
            }
            this.data.settings = { ...this.seed.settings };
          } else {
            this.data.settings = { ...defaultSettings, ...(snap.data() as Settings) };
          }
          this.loaded.add('settings');
          this.emit();
        },
        onErr,
      ),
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

  private put(c: Coll, o: { id: string }) {
    // Nicht auf den Server warten – Firestore puffert offline.
    setDoc(doc(this.db, this.base, c, o.id), clean(o)).catch((e) => this.setStatus('fehler', e.code));
    return Promise.resolve();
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
    deleteDoc(doc(this.db, this.base, 'rewards', id)).catch(() => {});
    return Promise.resolve();
  }
  deleteKid(id: string) {
    deleteDoc(doc(this.db, this.base, 'kids', id)).catch(() => {});
    return Promise.resolve();
  }
  deleteTask(id: string) {
    deleteDoc(doc(this.db, this.base, 'tasks', id)).catch(() => {});
    return Promise.resolve();
  }
  putTimetable(t: Timetable) {
    return this.put('timetables', t);
  }
  putChange(c: PlanChange) {
    return this.put('changes', c);
  }
  deleteChange(id: string) {
    deleteDoc(doc(this.db, this.base, 'changes', id)).catch(() => {});
    return Promise.resolve();
  }
  putSettings(s: Settings) {
    setDoc(doc(this.db, this.base, 'meta', 'settings'), clean(s)).catch((e) => this.setStatus('fehler', e.code));
    return Promise.resolve();
  }

  async replaceAll(d: AppData) {
    const ops: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
    for (const c of ['kids', 'tasks', 'entries', 'timetables', 'changes'] as Coll[]) {
      const list = ((d[c] ?? []) as { id: string }[]);
      const keep = new Set(list.map((x) => x.id));
      try {
        const existing = await getDocs(collection(this.db, this.base, c));
        existing.docs.forEach((x) => {
          if (!keep.has(x.id)) ops.push((b) => b.delete(x.ref));
        });
      } catch {
        /* offline – nur überschreiben */
      }
      list.forEach((x) => ops.push((b) => b.set(doc(this.db, this.base, c, x.id), clean(x))));
    }
    ops.push((b) => b.set(doc(this.db, this.base, 'meta', 'settings'), clean(d.settings)));
    for (let i = 0; i < ops.length; i += 450) {
      const b = writeBatch(this.db);
      ops.slice(i, i + 450).forEach((op) => op(b));
      b.commit().catch((e) => this.setStatus('fehler', e.code)); // offline: wird gepuffert
    }
  }

  dispose() {
    this.unsubs.forEach((u) => u());
    this.listeners.clear();
    this.statusListeners.clear();
    deleteApp(this.app).catch(() => {});
  }
}
