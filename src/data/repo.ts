import type { AppData, Entry, IconImage, Kid, PlanChange, RewardRecord, Settings, Task, Timetable } from '../types';

export type SyncState = 'lokal' | 'verbunden' | 'offline' | 'verbinde' | 'fehler';

export interface Repo {
  kind: 'local' | 'firebase' | 'claude' | 'cloudflare';
  subscribe(cb: (data: AppData) => void): () => void;
  onStatus(cb: (s: SyncState, detail?: string) => void): () => void;
  putEntry(e: Entry): Promise<void>;
  putTask(t: Task): Promise<void>;
  deleteTask(id: string): Promise<void>;
  deleteKid(id: string): Promise<void>;
  putKid(k: Kid): Promise<void>;
  putSettings(s: Settings): Promise<void>;
  putReward(r: RewardRecord): Promise<void>;
  putIcon(i: IconImage): Promise<void>;
  deleteReward(id: string): Promise<void>;
  putTimetable(t: Timetable): Promise<void>;
  putChange(c: PlanChange): Promise<void>;
  deleteChange(id: string): Promise<void>;
  replaceAll(d: AppData): Promise<void>;
  dispose(): void;
}

export interface FirebaseSetup {
  config: Record<string, string>;
  familyCode: string;
}

const FB_KEY = 'punkte-helden:firebase';

export function loadFirebaseSetup(): FirebaseSetup | null {
  try {
    const raw = localStorage.getItem(FB_KEY);
    return raw ? (JSON.parse(raw) as FirebaseSetup) : null;
  } catch {
    return null;
  }
}

export function saveFirebaseSetup(s: FirebaseSetup | null) {
  try {
    if (s) localStorage.setItem(FB_KEY, JSON.stringify(s));
    else localStorage.removeItem(FB_KEY);
  } catch {
    /* ignore */
  }
}

/** Akzeptiert JSON oder das JS-Objekt aus der Firebase-Konsole (const firebaseConfig = {...}). */
export function parseFirebaseConfig(text: string): Record<string, string> | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  let body = m[0];
  try {
    return JSON.parse(body);
  } catch {
    body = body
      .replace(/\/\/.*$/gm, '')
      .replace(/([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)\s*:/g, '$1"$2":')
      .replace(/'/g, '"')
      .replace(/,\s*}/g, '}');
    try {
      const obj = JSON.parse(body);
      return obj.apiKey && obj.projectId ? obj : null;
    } catch {
      return null;
    }
  }
}
