import { useEffect, useMemo, useState } from 'react';
import type { Kid } from '../types';
import type { CalEvent } from '../logic/plan';
import { inArtifact } from './env';

// Termine aus den Schulkalendern holt der Cloudflare Worker (/api/kalender).
// Hier: alle 30 Minuten abfragen, letzten Stand für Starts ohne Netz merken.

const CACHE_KEY = 'punkte-helden:kalender';
const REFRESH_MS = 15 * 60e3;

export interface CalendarState {
  events: CalEvent[];
  updated?: number;
  errors?: string[];
  available: boolean;
}

function readCache(): CalendarState {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) return { ...JSON.parse(raw), available: true };
  } catch {
    /* ignore */
  }
  return { events: [], available: false };
}

const sessionHeader = (): Record<string, string> => {
  try {
    const t = localStorage.getItem('punkte-helden:session');
    return t ? { 'x-session': t } : {};
  } catch {
    return {};
  }
};

export async function fetchCalendar(force = false): Promise<CalendarState | null> {
  if (inArtifact) return null;
  try {
    const r = await fetch('/api/kalender' + (force ? '?neu' : ''), { cache: 'no-store', headers: sessionHeader() });
    if (!r.ok) return null;
    const j = await r.json();
    if (!Array.isArray(j.events)) return null;
    const st: CalendarState = { events: j.events, updated: j.updated, errors: j.errors, available: true };
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ events: st.events, updated: st.updated, errors: st.errors }));
    } catch {
      /* ignore */
    }
    return st;
  } catch {
    return null;
  }
}

/** Ordnet die Kind-IDs aus den Kalender-Links den Kindern zu (z. B. "elia" → Kind „Eliah“) */
function remap(events: CalEvent[], kids: Kid[]): CalEvent[] {
  const ids = new Set(kids.map((k) => k.id));
  const find = (id: string) => {
    if (!id || ids.has(id)) return id;
    const k = kids.find((x) => x.name.toLowerCase().startsWith(id.toLowerCase()) || id.toLowerCase().startsWith(x.name.toLowerCase()));
    return k ? k.id : id;
  };
  return events.map((e) => (e.kidIds.every((k) => ids.has(k)) ? e : { ...e, kidIds: e.kidIds.map(find) }));
}

export function useCalendar(kids: Kid[]) {
  const [st, setSt] = useState<CalendarState>(readCache);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetchCalendar().then((r) => {
        if (alive && r) setSt(r);
      });
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [tick]);
  const events = useMemo(() => remap(st.events, kids), [st.events, kids]);
  return { ...st, events, reload: () => setTick((x) => x + 1), set: setSt };
}
