import type { AppData, Entry, IconImage, Kid, PlanChange, RewardRecord, Settings, Task, Timetable } from '../types';
import { createDefaultData, defaultSettings } from './defaults';
import type { Repo, SyncState } from './repo';

const KEY = 'punkte-helden:data';

export function readLocal(): AppData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw) as AppData;
      return { ...normalizeData(d), settings: { ...defaultSettings, ...d.settings } };
    }
  } catch {
    /* ignore */
  }
  return createDefaultData();
}

/** Fehlende (neuere) Sammlungen ergänzen, z. B. bei alten Backups */
export function normalizeData(d: AppData): AppData {
  return { ...d, rewards: d.rewards ?? [], icons: d.icons ?? [], timetables: d.timetables ?? [], changes: d.changes ?? [] };
}

function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  const i = list.findIndex((x) => x.id === item.id);
  if (i === -1) return [...list, item];
  const copy = list.slice();
  copy[i] = item;
  return copy;
}

/** Speichert im Browser; synchronisiert Tabs/Fenster desselben Geräts live (BroadcastChannel + storage-Event). */
export class LocalRepo implements Repo {
  kind = 'local' as const;
  private data: AppData = readLocal();
  private listeners = new Set<(d: AppData) => void>();
  private channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('punkte-helden') : null;
  private onStorage = (e: StorageEvent) => {
    if (e.key === KEY) this.reload();
  };

  constructor() {
    this.channel?.addEventListener('message', () => this.reload());
    window.addEventListener('storage', this.onStorage);
  }

  private reload() {
    this.data = readLocal();
    this.emit();
  }

  private emit() {
    this.listeners.forEach((l) => l(this.data));
  }

  private commit(next: AppData) {
    this.data = next;
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* Speicher voll – ignorieren */
    }
    this.channel?.postMessage('changed');
    this.emit();
  }

  subscribe(cb: (d: AppData) => void) {
    this.listeners.add(cb);
    cb(this.data);
    return () => void this.listeners.delete(cb);
  }
  onStatus(cb: (s: SyncState) => void) {
    cb('lokal');
    return () => {};
  }
  async putEntry(e: Entry) {
    this.commit({ ...this.data, entries: upsert(this.data.entries, e) });
  }
  async putTask(t: Task) {
    this.commit({ ...this.data, tasks: upsert(this.data.tasks, t) });
  }
  async deleteKid(id: string) {
    this.commit({ ...this.data, kids: this.data.kids.filter((k) => k.id !== id) });
  }
  async deleteTask(id: string) {
    this.commit({ ...this.data, tasks: this.data.tasks.filter((t) => t.id !== id) });
  }
  async putKid(k: Kid) {
    this.commit({ ...this.data, kids: upsert(this.data.kids, k) });
  }
  async putIcon(i: IconImage) {
    this.commit({ ...this.data, icons: upsert(this.data.icons, i) });
  }
  async putReward(r: RewardRecord) {
    this.commit({ ...this.data, rewards: upsert(this.data.rewards, r) });
  }
  async deleteReward(id: string) {
    this.commit({ ...this.data, rewards: this.data.rewards.filter((r) => r.id !== id) });
  }
  async putTimetable(t: Timetable) {
    this.commit({ ...this.data, timetables: upsert(this.data.timetables, t) });
  }
  async putChange(c: PlanChange) {
    this.commit({ ...this.data, changes: upsert(this.data.changes, c) });
  }
  async deleteChange(id: string) {
    this.commit({ ...this.data, changes: this.data.changes.filter((c) => c.id !== id) });
  }
  async putSettings(s: Settings) {
    this.commit({ ...this.data, settings: s });
  }
  async replaceAll(d: AppData) {
    this.commit(normalizeData(d));
  }
  dispose() {
    this.channel?.close();
    window.removeEventListener('storage', this.onStorage);
    this.listeners.clear();
  }
}
