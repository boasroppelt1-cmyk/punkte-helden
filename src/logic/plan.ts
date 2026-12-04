import type { AppData, Kid, Lesson, Period, PlanChange, Timetable } from '../types';

/** Termin aus dem Schulkalender (Elternnachricht), Zeiten als Ortszeit "YYYY-MM-DD" bzw. "YYYY-MM-DDTHH:MM" */
export interface CalEvent {
  id: string;
  title: string;
  start: string;
  /** Ganztägig: letzter Tag (einschließlich). Sonst Endzeit */
  end: string;
  allDay: boolean;
  location?: string;
  kidIds: string[];
}

export const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export const WEEKDAYS_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseYmd = (s: string) => {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
export const addDays = (s: string, n: number) => {
  const d = parseYmd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
export const toMin = (hhmm: string) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
};
export const fmtTime = (hhmm: string) => hhmm.replace(/^0(\d)/, '$1');
export const fmtDay = (s: string) => {
  const d = parseYmd(s);
  return `${d.getDate()}.${d.getMonth() + 1}.`;
};
/** Montag = 0 … Freitag = 4, Wochenende = -1 */
export const schoolDayIndex = (s: string) => {
  const w = parseYmd(s).getDay();
  return w >= 1 && w <= 5 ? w - 1 : -1;
};

const STD_PERIODS: Period[] = [
  { id: 's1', label: '1. Stunde', start: '07:45', end: '08:45' },
  { id: 's2', label: '2. Stunde', start: '08:45', end: '09:30' },
  { id: 's3', label: '3. Stunde', start: '09:30', end: '10:15' },
  { id: 'p1', label: 'Hofpause', start: '10:15', end: '10:40', pause: true },
  { id: 's4', label: '4. Stunde', start: '10:45', end: '11:30' },
  { id: 's5', label: '5. Stunde', start: '11:35', end: '12:20' },
  { id: 'p2', label: 'Hofpause', start: '12:20', end: '12:30', pause: true },
  { id: 's6', label: '6. Stunde', start: '12:30', end: '13:15' },
];

/** Leerer Plan mit üblichen Zeiten */
export function emptyTimetable(kidId: string): Timetable {
  return { id: kidId, kidId, periods: STD_PERIODS.map((p) => ({ ...p })), days: [{}, {}, {}, {}, {}], changedAt: 0 };
}

/** Gespeicherter Plan, sonst leerer Plan. (Die Startpläne legt der Server an, sie stehen nicht in der öffentlichen App.) */
export function timetableFor(data: AppData, kid: Kid): Timetable {
  return data.timetables.find((t) => t.kidId === kid.id) ?? emptyTimetable(kid.id);
}

export const hasPlans = (data: AppData) => data.timetables.length > 0;

// Ganztägige Termine, an denen keine Schule ist
const FREE_RE =
  /(ferien|feiertag|schulfrei|unterrichtsfrei|beweglicher|br[üu]ckentag|neujahr|heilige drei|karfreitag|ostermontag|ostersonntag|tag der arbeit|himmelfahrt|pfingstmontag|pfingstsonntag|fronleichnam|tag der deutschen einheit|allerheiligen|reformationstag|weihnachtstag|heiligabend|silvester|p[äa]dagogischer tag|studientag)/i;
export const isFreeEvent = (e: CalEvent) => e.allDay && FREE_RE.test(e.title);

const forKid = (kidId: string) => (e: { kidIds?: string[]; kidId?: string }) =>
  e.kidId ? e.kidId === kidId : !e.kidIds?.length || e.kidIds.includes(kidId);

/** Liegt der Tag in einem (ganztägigen) Termin? */
const covers = (e: CalEvent, date: string) => e.start.slice(0, 10) <= date && (e.allDay ? e.end : e.start).slice(0, 10) >= date;

export interface OffInfo {
  off: boolean;
  /** Grund, wenn nicht Wochenende: "Weihnachtsferien", "Ausflug" … */
  reason?: string;
  until?: string;
  weekend?: boolean;
}

export function offDay(date: string, kidId: string, events: CalEvent[], changes: PlanChange[]): OffInfo {
  const ch = changes.find((c) => c.kidId === kidId && c.date === date && c.kind === 'frei' && !c.periodId);
  if (ch) return { off: true, reason: ch.note || 'Schulfrei', until: date };
  const ev = events.filter(forKid(kidId)).filter((e) => isFreeEvent(e) && covers(e, date));
  if (ev.length) {
    // Ferien vor einzelnen Feiertagen nennen
    const best = ev.find((e) => /ferien/i.test(e.title)) ?? ev[0];
    return { off: true, reason: best.title, until: best.end.slice(0, 10) };
  }
  if (schoolDayIndex(date) < 0) return { off: true, weekend: true };
  return { off: false };
}

export interface Row {
  period: Period;
  lesson?: Lesson;
  change?: PlanChange;
  cancelled?: boolean;
  replaced?: boolean;
}

/** Stunden eines Tages inkl. Ausfall/Vertretung; Pausen nur zwischen Stunden, leere Stunden am Ende weg */
export function dayRows(tt: Timetable, date: string, changes: PlanChange[]): Row[] {
  const di = schoolDayIndex(date);
  const day = di >= 0 ? tt.days[di] ?? {} : {};
  const ch = changes.filter((c) => c.kidId === tt.kidId && c.date === date && c.periodId);
  const rows: Row[] = [...tt.periods]
    .sort((a, b) => toMin(a.start) - toMin(b.start))
    .map((p) => {
      const c = ch.find((x) => x.periodId === p.id && x.kind !== 'info') ?? ch.find((x) => x.periodId === p.id);
      let lesson = p.pause ? undefined : day[p.id];
      const row: Row = { period: p, lesson, change: c };
      if (c?.kind === 'ausfall') row.cancelled = true;
      if (c?.kind === 'vertretung') {
        lesson = { subject: c.subject || lesson?.subject || 'Vertretung', ...(c.teacher ? { teacher: c.teacher } : {}) };
        row.lesson = lesson;
        row.replaced = true;
      }
      return row;
    });
  const isLesson = (r: Row) => !r.period.pause && !!r.lesson?.subject;
  let last = -1;
  rows.forEach((r, i) => isLesson(r) && (last = i));
  const first = rows.findIndex(isLesson);
  if (last < 0) return [];
  return rows.slice(0, last + 1).filter((r, i) => !r.period.pause || (i > first && i < last));
}

/** Ende des Unterrichts (letzte nicht ausfallende Stunde) */
export function schoolEnd(rows: Row[]): string | null {
  const r = [...rows].reverse().find((x) => !x.period.pause && x.lesson && !x.cancelled);
  return r ? r.period.end : null;
}
export function schoolStart(rows: Row[]): string | null {
  const r = rows.find((x) => !x.period.pause && x.lesson && !x.cancelled);
  return r ? r.period.start : null;
}

/** Hinweise für den ganzen Tag (z. B. „Schwimmsachen mitbringen“) */
export const dayNotes = (changes: PlanChange[], kidId: string, date: string) =>
  changes.filter((c) => c.kidId === kidId && c.date === date && !c.periodId && c.kind !== 'frei');

export interface DayPick {
  date: string;
  /** "Heute" / "Morgen" / "Montag" / "Montag, 11.1." */
  label: string;
  isToday: boolean;
  rows: Row[];
  /** Heute ist schulfrei (Ferien, Feiertag, eingetragen) */
  todayOff?: OffInfo;
  /** Zwischen heute und dem gezeigten Tag liegen freie Schultage */
  skipped?: OffInfo;
}

export function dayLabel(date: string, today: string) {
  if (date === today) return 'Heute';
  if (date === addDays(today, 1)) return 'Morgen';
  const d = parseYmd(date);
  const wd = WEEKDAYS[d.getDay()];
  return date <= addDays(today, 6) ? wd : `${wd}, ${fmtDay(date)}`;
}

/** Welcher Tag gerade wichtig ist: heute bis kurz nach Schulschluss, danach der nächste Schultag */
export function pickDay(tt: Timetable, nowMs: number, events: CalEvent[], changes: PlanChange[], afterEndMin = 30): DayPick {
  const now = new Date(nowMs);
  const today = ymd(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const todayOff = offDay(today, tt.kidId, events, changes);
  if (!todayOff.off) {
    const rows = dayRows(tt, today, changes);
    const end = schoolEnd(rows);
    if (end && nowMin < toMin(end) + afterEndMin) return { date: today, label: 'Heute', isToday: true, rows };
  }
  let skipped: OffInfo | undefined;
  for (let i = 1; i <= 60; i++) {
    const date = addDays(today, i);
    const off = offDay(date, tt.kidId, events, changes);
    if (off.off) {
      if (!off.weekend && !skipped) skipped = off;
      continue;
    }
    const rows = dayRows(tt, date, changes);
    if (!rows.length) continue; // Tag ohne Unterricht im Plan
    return {
      date,
      label: dayLabel(date, today),
      isToday: false,
      rows,
      ...(todayOff.off && !todayOff.weekend ? { todayOff } : {}),
      ...(skipped ? { skipped } : {}),
    };
  }
  return { date: today, label: 'Heute', isToday: true, rows: [], ...(todayOff.off && !todayOff.weekend ? { todayOff } : {}) };
}

export type RowState = 'vorbei' | 'jetzt' | 'kommt';
export function rowState(r: Row, date: string, nowMs: number): RowState {
  const now = new Date(nowMs);
  const today = ymd(now);
  if (date !== today) return date < today ? 'vorbei' : 'kommt';
  const m = now.getHours() * 60 + now.getMinutes();
  if (m >= toMin(r.period.end)) return 'vorbei';
  if (m >= toMin(r.period.start)) return 'jetzt';
  return 'kommt';
}
/** Anteil der laufenden Stunde (0–1) */
export function rowProgress(r: Row, nowMs: number) {
  const now = new Date(nowMs);
  const m = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const a = toMin(r.period.start);
  const b = toMin(r.period.end);
  return b > a ? Math.min(1, Math.max(0, (m - a) / (b - a))) : 0;
}

// ---------- Fächer: Symbol und Farbe ----------
const STYLES: [RegExp, string, string][] = [
  [/sach.*kunst/i, '🖍️', '#f97316'],
  [/lesen/i, '📖', '#8b5cf6'],
  [/freiarbeit|^fa\b/i, '🧩', '#8b5cf6'],
  [/deutsch/i, '✏️', '#ef4444'],
  [/mathe/i, '🧮', '#3b82f6'],
  [/englisch/i, '💂', '#2563eb'],
  [/sach/i, '🔬', '#14b8a6'],
  [/kunst/i, '🎨', '#f97316'],
  [/jekits/i, '🎻', '#ec4899'],
  [/musik/i, '🎵', '#ec4899'],
  [/sport|schwimm/i, '⚽', '#22c55e'],
  [/relig/i, '🕊️', '#f59e0b'],
  [/vertretung/i, '🔄', '#64748b'],
];
export function subjectStyle(subject: string) {
  const s = STYLES.find(([re]) => re.test(subject));
  return { emoji: s?.[1] ?? '📘', color: s?.[2] ?? '#64748b' };
}

export const needsSportBag = (rows: Row[]) => rows.some((r) => !r.cancelled && /sport|schwimm/i.test(r.lesson?.subject ?? ''));

/** Kommende Termine (ohne die Ferientage selbst, aber mit deren Beginn) */
export function upcomingEvents(events: CalEvent[], kidIds: string[], nowMs: number, days = 14): CalEvent[] {
  const now = new Date(nowMs);
  const today = ymd(now);
  const until = addDays(today, days);
  const nowStr = `${today}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const seen = new Set<string>();
  return events
    .filter((e) => !e.kidIds.length || e.kidIds.some((k) => kidIds.includes(k)))
    .filter((e) => {
      const start = e.start.slice(0, 10);
      if (start > until) return false;
      if (isFreeEvent(e)) return start > today; // Ferien nur ankündigen
      return e.allDay ? e.end >= today : (e.end || e.start) >= nowStr;
    })
    .filter((e) => {
      // Gleicher Termin für beide Kinder nur einmal
      const k = e.title + '|' + e.start;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => a.start.localeCompare(b.start));
}

export function fmtEventWhen(e: CalEvent, nowMs: number) {
  const today = ymd(new Date(nowMs));
  const d = e.start.slice(0, 10);
  const day = d === today ? 'Heute' : d === addDays(today, 1) ? 'Morgen' : `${WEEKDAYS_SHORT[parseYmd(d).getDay()]} ${fmtDay(d)}`;
  if (e.allDay) {
    const end = e.end.slice(0, 10);
    return end > d ? `${day} – ${WEEKDAYS_SHORT[parseYmd(end).getDay()]} ${fmtDay(end)}` : day;
  }
  return `${day} ${fmtTime(e.start.slice(11, 16))} Uhr`;
}
