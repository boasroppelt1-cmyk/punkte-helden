import type { AppData, Entry, IconImage, Kid, PlanChange, RewardRecord, Settings, Task, Timetable } from '../types';
import { defaultSettings } from './defaults';
import type { Repo, SyncState } from './repo';
import { monitorOnly } from './env';

type Coll = 'kids' | 'tasks' | 'entries' | 'rewards' | 'icons' | 'timetables' | 'changes';
type Op = { op: 'put'; coll: Coll | 'meta'; id: string; data: unknown } | { op: 'del'; coll: Coll; id: string } | { op: 'clear'; coll: Coll };
type Doc = { coll: Coll | 'meta'; id: string; data: any };

const COLLS: Coll[] = ['kids', 'tasks', 'entries', 'rewards', 'icons', 'timetables', 'changes'];
const QUEUE_KEY = 'punkte-helden:cf-queue';
const KEY_KEY = 'punkte-helden:cf-key';
export const CF_FLAG = 'punkte-helden:cloudflare';
const SESSION_KEY = 'punkte-helden:session';
const sessionHeader = (): Record<string, string> => {
  try {
    const t = localStorage.getItem(SESSION_KEY);
    return t ? { 'x-session': t } : {};
  } catch {
    return {};
  }
};
const POLL_MS = 2500;
const POLL_HIDDEN_MS = 20000;
const clean = <T,>(o: T): T => JSON.parse(JSON.stringify(o));

/** Familien-Schlüssel aus ?key=… übernehmen und aus der Adresszeile entfernen */
export function familyKey(): string {
  try {
    const u = new URL(location.href);
    const k = u.searchParams.get('key');
    if (k) {
      localStorage.setItem(KEY_KEY, k);
      u.searchParams.delete('key');
      history.replaceState(null, '', u.pathname + u.search + u.hash);
    }
    return localStorage.getItem(KEY_KEY) || '';
  } catch {
    return '';
  }
}

/** Läuft die App auf dem eigenen Cloudflare Worker? (Merkt sich das für Starts ohne Netz) */
export async function detectCloudflare(): Promise<boolean> {
  try {
    if (localStorage.getItem(CF_FLAG) === '1') return true;
  } catch {
    /* ignore */
  }
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 3000);
    const r = await fetch('/api/ping', { cache: 'no-store', signal: ctl.signal });
    clearTimeout(t);
    const j = r.ok ? await r.json() : null;
    if (j?.app === 'punkte-helden') {
      try {
        localStorage.setItem(CF_FLAG, '1');
      } catch {
        /* ignore */
      }
      return true;
    }
  } catch {
    /* kein Worker */
  }
  return false;
}

/** Anmeldeseite, danach zurück zur aktuellen Seite (z. B. /stundenplan) */
const loginUrl = () => (location.pathname !== '/' ? '/login?next=' + encodeURIComponent(location.pathname) : '/login');

/** Zur Anmeldeseite, wenn dieses Gerät nicht angemeldet ist – gilt auch für den Übersichts-Monitor */
export async function ensureLogin(): Promise<void> {
  try {
    const r = await fetch('/api/me', { cache: 'no-store', headers: sessionHeader() });
    const j = r.ok ? await r.json() : null;
    if (j && j.loggedIn === false) {
      location.replace(loginUrl());
      await new Promise(() => {}); // auf die Weiterleitung warten
    }
  } catch {
    /* offline: mit der lokalen Kopie weiterarbeiten */
  }
}

/**
 * Speicher auf dem eigenen Cloudflare Worker (D1-Datenbank).
 * Änderungen werden sofort lokal angezeigt, in eine Warteschlange gelegt und hochgeladen.
 * Alle Geräte fragen alle 2,5 s nach Neuem, dadurch feiert der Monitor live mit.
 * Ohne Netz läuft die App weiter und lädt später hoch.
 */
export class CloudflareRepo implements Repo {
  kind = 'cloudflare' as const;
  private data: AppData;
  private rev = 0;
  private loaded = false;
  private queue: Op[] = [];
  private listeners = new Set<(d: AppData) => void>();
  private statusListeners = new Set<(s: SyncState, detail?: string) => void>();
  private status: SyncState = 'verbinde';
  private detail?: string;
  private timer?: number;
  private busy = false;
  private again = false;
  private disposed = false;
  private key = familyKey();
  private onVisible = () => {
    if (document.visibilityState === 'visible') this.kick();
  };

  constructor(seed: AppData) {
    this.data = clean(seed);
    try {
      this.queue = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
    } catch {
      this.queue = [];
    }
    document.addEventListener('visibilitychange', this.onVisible);
    window.addEventListener('online', this.onVisible);
    this.kick();
  }

  // ---------- Status & Abonnements ----------
  private setStatus(s: SyncState, detail?: string) {
    if (s === this.status && detail === this.detail) return;
    this.status = s;
    this.detail = detail;
    this.statusListeners.forEach((l) => l(s, detail));
  }
  private emit() {
    if (!this.loaded) return;
    const d = { ...this.data };
    this.listeners.forEach((l) => l(d));
  }
  subscribe(cb: (d: AppData) => void) {
    this.listeners.add(cb);
    if (this.loaded) cb({ ...this.data });
    return () => void this.listeners.delete(cb);
  }
  onStatus(cb: (s: SyncState, detail?: string) => void) {
    this.statusListeners.add(cb);
    cb(this.status, this.detail);
    return () => void this.statusListeners.delete(cb);
  }

  // ---------- Netzwerk ----------
  private async call(path: string, init?: RequestInit) {
    const r = await fetch(path, {
      ...init,
      cache: 'no-store',
      headers: { 'content-type': 'application/json', ...sessionHeader(), ...(this.key ? { 'x-family-key': this.key } : {}) },
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || 'HTTP ' + r.status), { status: r.status, code: j.code });
    return j;
  }

  /** Sofort synchronisieren (läuft nie doppelt) */
  private kick() {
    if (this.disposed) return;
    clearTimeout(this.timer);
    if (this.busy) {
      this.again = true;
      return;
    }
    void this.cycle();
  }

  private async cycle() {
    this.busy = true;
    try {
      await this.flush();
      await this.pull();
      this.setStatus(this.queue.length ? 'offline' : 'verbunden');
    } catch (e: any) {
      if (e?.status === 401) {
        // Anmeldung abgelaufen oder Passwort geändert: auch der Monitor muss sich neu anmelden
        this.setStatus('fehler', 'Bitte neu anmelden');
        location.replace(loginUrl());
      }
      else if (e?.status) this.setStatus('fehler', e.message);
      else this.setStatus('offline', this.queue.length ? this.queue.length + ' Änderung(en) warten' : undefined);
      if (!this.loaded) {
        // Ohne Netz gestartet: mit der lokalen Kopie weiterarbeiten
        this.loaded = true;
        this.reapplyQueue();
        this.emit();
      }
    } finally {
      this.busy = false;
      if (this.disposed) return;
      if (this.again) {
        this.again = false;
        this.kick();
      } else {
        this.timer = window.setTimeout(() => this.kick(), document.visibilityState === 'hidden' ? POLL_HIDDEN_MS : POLL_MS);
      }
    }
  }

  private saveQueue() {
    try {
      localStorage.setItem(QUEUE_KEY, JSON.stringify(this.queue));
    } catch {
      /* ignore */
    }
  }

  private async flush() {
    while (this.queue.length) {
      const chunk = this.queue.slice(0, 40);
      try {
        await this.call('/api/batch', { method: 'POST', body: JSON.stringify({ ops: chunk }) });
      } catch (e: any) {
        if (e?.status === 401 && e?.code === 'login') {
          // Abgemeldet: zur Anmeldung
          location.replace(loginUrl());
          throw e;
        } else if (e?.status !== 400) throw e; // Abgelehnte Daten (400) verwerfen, sonst später erneut versuchen
      }
      this.queue.splice(0, chunk.length);
      this.saveQueue();
    }
  }

  private async pull(): Promise<void> {
    const since = this.loaded && this.rev ? this.rev : 0;
    const res: { rev: number; full: boolean; docs: Doc[] } = await this.call('/api/sync?since=' + since);
    const firstLoad = !this.loaded;
    if (res.full) {
      if (res.rev === 0 && res.docs.length === 0 && !monitorOnly) {
        // Leerer Server: Startdaten bzw. Daten dieses Geräts hochladen
        this.rev = 0;
        this.loaded = true;
        this.queueReplace(this.data);
        await this.flush();
        await this.pull();
        return;
      }
      const next: AppData = { kids: [], tasks: [], entries: [], rewards: [], icons: [], timetables: [], changes: [], settings: { ...defaultSettings } };
      for (const d of res.docs) {
        if (d.coll === 'meta') {
          if (d.id === 'settings') next.settings = { ...defaultSettings, ...d.data };
        } else if (COLLS.includes(d.coll)) (next[d.coll] as any[]).push(d.data);
      }
      this.data = next;
    } else {
      for (const d of res.docs) this.applyDoc(d);
    }
    this.rev = res.rev;
    this.loaded = true;
    if (res.full || res.docs.length || firstLoad) {
      this.reapplyQueue();
      this.sort();
      this.emit();
    }
  }

  private applyDoc(d: Doc) {
    if (d.coll === 'meta') {
      if (d.id === 'settings' && d.data) this.data.settings = { ...defaultSettings, ...d.data };
      return;
    }
    if (!COLLS.includes(d.coll)) return;
    const list = (this.data[d.coll] as { id: string }[]).filter((x) => x.id !== d.id);
    if (d.data) list.push(d.data);
    (this.data as any)[d.coll] = list;
  }

  private sort() {
    this.data.entries = [...this.data.entries].sort((a, b) => a.createdAt - b.createdAt);
  }

  /** Noch nicht hochgeladene Änderungen über den Serverstand legen */
  private reapplyQueue() {
    for (const op of this.queue) this.applyLocal(op);
  }

  private applyLocal(op: Op) {
    if (op.op === 'clear') (this.data as any)[op.coll] = [];
    else if (op.op === 'del') this.applyDoc({ coll: op.coll, id: op.id, data: null });
    else this.applyDoc({ coll: op.coll, id: op.id, data: op.data });
  }

  // ---------- Schreiben ----------
  private write(...ops: Op[]) {
    for (const op of ops) {
      this.queue.push(op);
      this.applyLocal(op);
    }
    this.saveQueue();
    this.sort();
    this.emit();
    this.kick();
    return Promise.resolve();
  }
  private put(coll: Coll, o: { id: string }) {
    return this.write({ op: 'put', coll, id: o.id, data: clean(o) });
  }
  putEntry(e: Entry) {
    return this.put('entries', e);
  }
  putTask(t: Task) {
    return this.put('tasks', t);
  }
  putKid(k: Kid) {
    return this.put('kids', k);
  }
  putReward(r: RewardRecord) {
    return this.put('rewards', r);
  }
  putIcon(i: IconImage) {
    return this.put('icons', i);
  }
  deleteTask(id: string) {
    return this.write({ op: 'del', coll: 'tasks', id });
  }
  deleteKid(id: string) {
    return this.write({ op: 'del', coll: 'kids', id });
  }
  deleteReward(id: string) {
    return this.write({ op: 'del', coll: 'rewards', id });
  }
  putTimetable(t: Timetable) {
    return this.put('timetables', t);
  }
  putChange(c: PlanChange) {
    return this.put('changes', c);
  }
  deleteChange(id: string) {
    return this.write({ op: 'del', coll: 'changes', id });
  }
  putSettings(s: Settings) {
    return this.write({ op: 'put', coll: 'meta', id: 'settings', data: clean(s) });
  }

  private queueReplace(d: AppData) {
    const ops: Op[] = [];
    for (const c of COLLS) {
      ops.push({ op: 'clear', coll: c });
      for (const x of (d[c] ?? []) as { id: string }[]) ops.push({ op: 'put', coll: c, id: x.id, data: clean(x) });
    }
    // Einstellungen zuletzt: markiert den Speicher als "eingerichtet"
    ops.push({ op: 'put', coll: 'meta', id: 'settings', data: clean(d.settings) });
    this.queue.push(...ops);
    this.saveQueue();
    this.data = clean({ ...d, rewards: d.rewards ?? [], icons: d.icons ?? [], timetables: d.timetables ?? [], changes: d.changes ?? [] });
  }

  async replaceAll(d: AppData) {
    this.queueReplace(d);
    this.sort();
    this.emit();
    this.kick();
  }

  dispose() {
    this.disposed = true;
    clearTimeout(this.timer);
    document.removeEventListener('visibilitychange', this.onVisible);
    window.removeEventListener('online', this.onVisible);
    this.listeners.clear();
    this.statusListeners.clear();
  }
}
