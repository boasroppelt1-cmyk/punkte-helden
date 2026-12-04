import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AppData, Entry, Kid, PlanChange, Settings, Task, Timetable } from '../types';
import { AVATARS, DEFAULT_REWARD, KID_COLORS } from './defaults';
import { LocalRepo, readLocal } from './localRepo';
import { loadFirebaseSetup, saveFirebaseSetup, type FirebaseSetup, type Repo, type SyncState } from './repo';
import { setSoundEnabled } from '../fx/sound';
import { setIconImages } from '../components/TaskIcon';
import { inArtifact, useCapability } from './env';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

interface Store {
  data: AppData;
  ready: boolean;
  sync: { state: SyncState; detail?: string; kind: Repo['kind'] };
  addTaskEntry(kidId: string, task: Task): Entry;
  addBonus(kidId: string, points: number, note: string): void;
  setStatus(entry: Entry, status: Entry['status']): void;
  saveTask(t: Task): void;
  deleteTask(id: string): void;
  addKid(): void;
  deleteKid(id: string): void;
  saveKid(k: Kid): void;
  saveSettings(s: Partial<Settings>): void;
  giveReward(kid: Kid, level: number): void;
  /** Speichert ein eigenes Bild und liefert den Verweis "img:<id>" */
  addIcon(dataUrl: string): string;
  ungiveReward(id: string): void;
  saveTimetable(t: Timetable): void;
  saveChange(c: PlanChange): void;
  deleteChange(id: string): void;
  importData(d: AppData): Promise<void>;
  connectFirebase(s: FirebaseSetup): Promise<void>;
  disconnectFirebase(): void;
}

const Ctx = createContext<Store | null>(null);

async function makeRepo(): Promise<Repo> {
  if (inArtifact) {
    // Als Claude-Artifact: gemeinsamer Datenspeicher für alle Geräte
    const db = await useCapability('db');
    if (db) {
      const { ClaudeDbRepo } = await import('./claudeDbRepo');
      return new ClaudeDbRepo(db, readLocal());
    }
    return new LocalRepo();
  }
  // Auf dem eigenen Cloudflare Worker: gemeinsamer Speicher in der D1-Datenbank
  const cf = await import('./cloudflareRepo');
  if (await cf.detectCloudflare()) {
    await cf.ensureLogin();
    return new cf.CloudflareRepo(readLocal());
  }
  const fb = loadFirebaseSetup();
  if (fb) {
    try {
      const { FirebaseRepo } = await import('./firebaseRepo');
      return new FirebaseRepo(fb, readLocal());
    } catch (e) {
      console.error('Firebase konnte nicht starten, nutze lokal', e);
    }
  }
  return new LocalRepo();
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(() => readLocal());
  const [ready, setReady] = useState(false);
  const [sync, setSync] = useState<Store['sync']>({ state: 'lokal', kind: 'local' });
  const repoRef = useRef<Repo | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;

  const attach = useCallback((repo: Repo) => {
    repoRef.current?.dispose();
    repoRef.current = repo;
    const u1 = repo.subscribe((d) => {
      setData(d);
      setReady(true);
      // Lokale Kopie als Cache/Notfall-Backup behalten
      if (repo.kind !== 'local') {
        try {
          localStorage.setItem('punkte-helden:data', JSON.stringify(d));
        } catch {
          /* ignore */
        }
      }
    });
    const u2 = repo.onStatus((state, detail) => setSync({ state, detail, kind: repo.kind }));
    return () => {
      u1();
      u2();
    };
  }, []);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    let alive = true;
    makeRepo().then((r) => {
      if (alive) cleanup = attach(r);
      else r.dispose();
    });
    return () => {
      alive = false;
      cleanup?.();
    };
  }, [attach]);

  useEffect(() => setSoundEnabled(data.settings.sound), [data.settings.sound]);
  // Eigene Bilder vor dem Rendern registrieren
  setIconImages(data.icons ?? []);

  const repo = () => repoRef.current!;

  const store = useMemo<Store>(
    () => ({
      data,
      ready,
      sync,
      addTaskEntry(kidId, task) {
        const now = Date.now();
        const auto = !dataRef.current.settings.requireApproval;
        const e: Entry = {
          id: uid(),
          kidId,
          taskId: task.id,
          title: task.title,
          emoji: task.emoji,
          points: task.points,
          category: task.category,
          ...(task.grade !== undefined ? { grade: task.grade } : {}),
          status: auto ? 'approved' : 'pending',
          createdAt: now,
          ...(auto ? { approvedAt: now } : {}),
          changedAt: now,
        };
        repo().putEntry(e);
        return e;
      },
      addBonus(kidId, points, note) {
        const now = Date.now();
        repo().putEntry({
          id: uid(),
          kidId,
          taskId: null,
          title: note || 'Bonuspunkte',
          emoji: '🎁',
          points,
          category: 'bonus',
          note,
          status: 'approved',
          createdAt: now,
          approvedAt: now,
          changedAt: now,
        });
      },
      setStatus(entry, status) {
        const now = Date.now();
        repo().putEntry({ ...entry, status, changedAt: now, ...(status === 'approved' ? { approvedAt: now } : {}) });
      },
      saveTask: (t) => void repo().putTask(t),
      deleteTask: (id) => void repo().deleteTask(id),
      addKid() {
        const kids = dataRef.current.kids;
        const color = KID_COLORS.find((c) => !kids.some((k) => k.color === c)) ?? KID_COLORS[kids.length % KID_COLORS.length];
        const avatar = AVATARS.find((a) => !kids.some((k) => k.avatar === a)) ?? '⭐';
        const order = Math.max(-1, ...kids.map((k) => k.order)) + 1;
        repo().putKid({ id: 'kind-' + uid(), name: 'Neues Kind', color, avatar, order, reward: { ...DEFAULT_REWARD } });
      },
      deleteKid: (id) => void repo().deleteKid(id),
      saveKid: (k) => void repo().putKid(k),
      saveSettings: (s) => void repo().putSettings({ ...dataRef.current.settings, ...s }),
      giveReward(kid, level) {
        const r = kid.reward ?? DEFAULT_REWARD;
        repo().putReward({ id: `${kid.id}-${level}`, kidId: kid.id, level, title: r.title, emoji: r.emoji, givenAt: Date.now() });
      },
      ungiveReward: (id) => void repo().deleteReward(id),
      saveTimetable: (t) => void repo().putTimetable({ ...t, changedAt: Date.now() }),
      saveChange: (c) => void repo().putChange(c),
      deleteChange: (id) => void repo().deleteChange(id),
      addIcon(dataUrl) {
        const id = 'i' + uid();
        repo().putIcon({ id, data: dataUrl, createdAt: Date.now() });
        return 'img:' + id;
      },
      importData: (d) => repo().replaceAll(d),
      async connectFirebase(setup) {
        saveFirebaseSetup(setup);
        const { FirebaseRepo } = await import('./firebaseRepo');
        attach(new FirebaseRepo(setup, dataRef.current));
      },
      disconnectFirebase() {
        saveFirebaseSetup(null);
        attach(new LocalRepo());
      },
    }),
    [data, ready, sync, attach],
  );

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider fehlt');
  return s;
}
