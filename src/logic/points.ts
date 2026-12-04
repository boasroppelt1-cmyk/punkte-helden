import type { AppData, Category, Entry, Kid } from '../types';

// ---------- Zeit-Helfer ----------
export const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (ts: number | Date) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const startOfDay = (ts: number) => {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
export const startOfWeek = (ts: number) => {
  const d = new Date(startOfDay(ts));
  const wd = (d.getDay() + 6) % 7; // Montag = 0
  d.setDate(d.getDate() - wd);
  return d.getTime();
};
export const startOfMonth = (ts: number) => {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
};
const addDays = (ts: number, n: number) => {
  const d = new Date(ts);
  d.setDate(d.getDate() + n);
  return d.getTime();
};
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

export const counted = (e: Entry) => e.status === 'approved';
export const approvedOf = (data: AppData, kidId?: string) =>
  data.entries.filter((e) => counted(e) && (!kidId || e.kidId === kidId)).sort((a, b) => a.createdAt - b.createdAt);
export const totalOf = (data: AppData, kidId: string) => approvedOf(data, kidId).reduce((s, e) => s + e.points, 0);

// ---------- Meilensteine & Stufen ----------
export interface Tier {
  name: string;
  colors: [string, string];
  emoji: string;
}
export const TIERS: Tier[] = [
  { name: 'Bronze', colors: ['#e3a36b', '#9c5b2c'], emoji: '🥉' },
  { name: 'Silber', colors: ['#f1f5f9', '#94a3b8'], emoji: '🥈' },
  { name: 'Gold', colors: ['#fde68a', '#d97706'], emoji: '🥇' },
  { name: 'Platin', colors: ['#e0f2fe', '#64748b'], emoji: '💿' },
  { name: 'Smaragd', colors: ['#6ee7b7', '#047857'], emoji: '💚' },
  { name: 'Saphir', colors: ['#93c5fd', '#1d4ed8'], emoji: '💙' },
  { name: 'Rubin', colors: ['#fda4af', '#be123c'], emoji: '❤️' },
  { name: 'Diamant', colors: ['#e0ffff', '#22d3ee'], emoji: '💎' },
  { name: 'Meister', colors: ['#d8b4fe', '#7e22ce'], emoji: '👑' },
  { name: 'Legende', colors: ['#fef08a', '#f43f5e'], emoji: '🌟' },
];
export const STEPS_PER_TIER = 3;

export interface MilestoneInfo {
  level: number; // erreichte Meilensteine
  index: number;
  tier: Tier;
  step: number; // 1..3 (bei Legende: beliebig)
  label: string;
}

/** Meilenstein Nr. n (ab 1) → Stufe */
export function milestone(n: number): MilestoneInfo {
  const idx = Math.max(0, n - 1);
  const tierIdx = Math.min(TIERS.length - 1, Math.floor(idx / STEPS_PER_TIER));
  const step = tierIdx === TIERS.length - 1 ? idx - tierIdx * STEPS_PER_TIER + 1 : (idx % STEPS_PER_TIER) + 1;
  const tier = TIERS[tierIdx];
  const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  const label = `${tier.name} ${step <= 10 ? roman[step - 1] : step}`;
  return { level: n, index: tierIdx, tier, step, label };
}

export function progressOf(total: number, size: number) {
  const level = Math.floor(total / size);
  const inLevel = total - level * size;
  return { level, inLevel, size, toGo: size - inLevel, ratio: inLevel / size, next: milestone(level + 1), current: level > 0 ? milestone(level) : null };
}

/** Zeitpunkte, zu denen Meilensteine erreicht wurden */
export function milestoneDates(entries: Entry[], size: number): number[] {
  const dates: number[] = [];
  let sum = 0;
  for (const e of entries) {
    const before = Math.floor(sum / size);
    sum += e.points;
    const after = Math.floor(sum / size);
    for (let i = before; i < after; i++) dates.push(e.approvedAt ?? e.createdAt);
  }
  return dates;
}

// ---------- Streaks ----------
export function streaks(entries: Entry[], now = Date.now()) {
  const days = [...new Set(entries.map((e) => startOfDay(e.createdAt)))].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  let prev = 0;
  for (const d of days) {
    run = prev && dayKey(addDays(prev, 1)) === dayKey(d) ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  const today = startOfDay(now);
  const last = days[days.length - 1];
  const current = last && (dayKey(last) === dayKey(today) || dayKey(last) === dayKey(addDays(today, -1))) ? run : 0;
  return { current, best, activeToday: !!last && dayKey(last) === dayKey(today) };
}

// ---------- Abzeichen ----------
interface Counters {
  total: number;
  lernen: number;
  haushalt: number;
  allgemein: number;
  bonus: number;
  goodGrade: number;
  grade1: number;
  streak: number;
  bestDay: number;
  mixedDay: boolean;
}

export interface BadgeDef {
  id: string;
  name: string;
  emoji: string;
  desc: string;
  color: string;
  check: (c: Counters) => boolean;
  /** Fortschritt für Anzeige */
  progress?: (c: Counters) => [number, number];
}

export const BADGES: BadgeDef[] = [
  { id: 'erster', name: 'Erster Punkt', emoji: '🌟', desc: 'Den allerersten Punkt gesammelt', color: '#facc15', check: (c) => c.total >= 1 },
  { id: 'gute-note', name: 'Erste gute Note', emoji: '📝', desc: 'Eine 1 oder 2 nach Hause gebracht', color: '#60a5fa', check: (c) => c.goodGrade >= 1 },
  { id: 'einser', name: 'Einser-Kind', emoji: '🏅', desc: 'Eine glatte 1!', color: '#f59e0b', check: (c) => c.grade1 >= 1 },
  { id: 'lern-fuchs', name: 'Lern-Fuchs', emoji: '🦊', desc: '10× gelernt', color: '#fb923c', check: (c) => c.lernen >= 10, progress: (c) => [c.lernen, 10] },
  { id: 'buecherwurm', name: 'Bücherwurm', emoji: '🐛', desc: '30× gelernt', color: '#84cc16', check: (c) => c.lernen >= 30, progress: (c) => [c.lernen, 30] },
  { id: 'haushalts-held', name: 'Haushalts-Held', emoji: '🦸', desc: '10× im Haushalt geholfen', color: '#ef4444', check: (c) => c.haushalt >= 10, progress: (c) => [c.haushalt, 10] },
  { id: 'haushalts-profi', name: 'Haushalts-Profi', emoji: '🏠', desc: '30× im Haushalt geholfen', color: '#a855f7', check: (c) => c.haushalt >= 30, progress: (c) => [c.haushalt, 30] },
  { id: 'streak3', name: 'Feuer gefangen', emoji: '🔥', desc: '3 Tage in Folge etwas gemacht', color: '#f97316', check: (c) => c.streak >= 3, progress: (c) => [c.streak, 3] },
  { id: 'streak5', name: '5-Tage-Flamme', emoji: '☄️', desc: '5 Tage in Folge etwas gemacht', color: '#dc2626', check: (c) => c.streak >= 5, progress: (c) => [c.streak, 5] },
  { id: 'streak7', name: 'Wochen-Champion', emoji: '🏆', desc: '7 Tage in Folge etwas gemacht', color: '#eab308', check: (c) => c.streak >= 7, progress: (c) => [c.streak, 7] },
  { id: 'streak14', name: 'Unaufhaltsam', emoji: '🚀', desc: '14 Tage in Folge etwas gemacht', color: '#6366f1', check: (c) => c.streak >= 14, progress: (c) => [c.streak, 14] },
  { id: 'power-tag', name: 'Power-Tag', emoji: '⚡', desc: '10 Punkte an einem Tag', color: '#facc15', check: (c) => c.bestDay >= 10, progress: (c) => [c.bestDay, 10] },
  { id: 'allrounder', name: 'Allrounder', emoji: '🌈', desc: 'Lernen und Haushalt am selben Tag', color: '#ec4899', check: (c) => c.mixedDay },
  { id: 'extra-lob', name: 'Extra-Lob', emoji: '🎁', desc: 'Bonuspunkte von Mama oder Papa bekommen', color: '#14b8a6', check: (c) => c.bonus >= 1 },
  { id: 'p50', name: '50 Punkte', emoji: '🎈', desc: 'Insgesamt 50 Punkte', color: '#38bdf8', check: (c) => c.total >= 50, progress: (c) => [c.total, 50] },
  { id: 'p100', name: '100 Punkte', emoji: '💯', desc: 'Insgesamt 100 Punkte', color: '#f43f5e', check: (c) => c.total >= 100, progress: (c) => [c.total, 100] },
  { id: 'p250', name: '250 Punkte', emoji: '🪐', desc: 'Insgesamt 250 Punkte', color: '#8b5cf6', check: (c) => c.total >= 250, progress: (c) => [c.total, 250] },
];

export interface Unlocked {
  def: BadgeDef;
  at: number;
}

/** Spielt alle bestätigten Einträge chronologisch durch und merkt sich, wann welches Abzeichen fiel. */
export function badgesOf(entries: Entry[]) {
  const c: Counters = { total: 0, lernen: 0, haushalt: 0, allgemein: 0, bonus: 0, goodGrade: 0, grade1: 0, streak: 0, bestDay: 0, mixedDay: false };
  const unlocked = new Map<string, number>();
  const perDay = new Map<string, { pts: number; cats: Set<Category> }>();
  let lastDay = 0;
  let run = 0;
  for (const e of entries) {
    c.total += e.points;
    if (e.category in c) c[e.category] += 1;
    if (e.grade !== undefined && e.grade <= 2) c.goodGrade++;
    if (e.grade === 1) c.grade1++;
    const d = startOfDay(e.createdAt);
    if (d !== lastDay) {
      run = lastDay && dayKey(addDays(lastDay, 1)) === dayKey(d) ? run + 1 : 1;
      lastDay = d;
    }
    c.streak = Math.max(c.streak, run);
    const k = dayKey(d);
    const pd = perDay.get(k) ?? { pts: 0, cats: new Set<Category>() };
    pd.pts += e.points;
    pd.cats.add(e.category);
    perDay.set(k, pd);
    c.bestDay = Math.max(c.bestDay, pd.pts);
    if (pd.cats.has('lernen') && pd.cats.has('haushalt')) c.mixedDay = true;
    for (const b of BADGES) if (!unlocked.has(b.id) && b.check(c)) unlocked.set(b.id, e.approvedAt ?? e.createdAt);
  }
  const list: Unlocked[] = BADGES.filter((b) => unlocked.has(b.id)).map((b) => ({ def: b, at: unlocked.get(b.id)! }));
  return { unlocked: list, counters: c, has: (id: string) => unlocked.has(id) };
}

export interface Award {
  kind: 'milestone' | 'badge';
  at: number;
  milestone?: MilestoneInfo;
  badge?: BadgeDef;
}

/** Alle Auszeichnungen eines Kindes (Meilensteine + Abzeichen), neueste zuerst */
export function awardsOf(data: AppData, kidId: string): Award[] {
  const entries = approvedOf(data, kidId);
  const ms = milestoneDates(entries, data.settings.milestoneSize).map((at, i) => ({ kind: 'milestone' as const, at, milestone: milestone(i + 1) }));
  const bs = badgesOf(entries).unlocked.map((u) => ({ kind: 'badge' as const, at: u.at, badge: u.def }));
  return [...ms, ...bs].sort((a, b) => b.at - a.at);
}

// ---------- Statistik ----------
export type Range = 'tag' | 'woche' | 'monat';
export interface Bucket {
  key: string;
  label: string;
  start: number;
  end: number;
}

export function buckets(range: Range, now = Date.now()): Bucket[] {
  const out: Bucket[] = [];
  if (range === 'tag') {
    const today = startOfDay(now);
    for (let i = 6; i >= 0; i--) {
      const s = addDays(today, -i);
      out.push({ key: dayKey(s), label: i === 0 ? 'Heute' : WD[new Date(s).getDay()], start: s, end: addDays(s, 1) });
    }
  } else if (range === 'woche') {
    const w = startOfWeek(now);
    for (let i = 7; i >= 0; i--) {
      const s = addDays(w, -7 * i);
      const d = new Date(s);
      out.push({ key: 'w' + s, label: i === 0 ? 'Diese' : `${d.getDate()}.${d.getMonth() + 1}.`, start: s, end: addDays(s, 7) });
    }
  } else {
    const d = new Date(now);
    for (let i = 5; i >= 0; i--) {
      const s = new Date(d.getFullYear(), d.getMonth() - i, 1).getTime();
      const e = new Date(d.getFullYear(), d.getMonth() - i + 1, 1).getTime();
      out.push({ key: 'm' + s, label: MON[new Date(s).getMonth()], start: s, end: e });
    }
  }
  return out;
}

export function sumIn(entries: Entry[], start: number, end: number, filter?: (e: Entry) => boolean) {
  let s = 0;
  for (const e of entries) if (e.createdAt >= start && e.createdAt < end && (!filter || filter(e))) s += e.points;
  return s;
}

export function teamWeek(data: AppData, now = Date.now()) {
  const s = startOfWeek(now);
  const e = addDays(s, 7);
  const all = approvedOf(data);
  const perKid = data.kids.map((k) => ({ kid: k, pts: sumIn(all.filter((x) => x.kidId === k.id), s, e) }));
  return { total: perKid.reduce((a, b) => a + b.pts, 0), perKid };
}

export function teamMessage(total: number, kids: Kid[]) {
  const n = kids.map((k) => k.name);
  const names = n.length > 1 ? n.slice(0, -1).join(', ') + ' & ' + n[n.length - 1] : n.join('');
  if (total === 0) return `Los geht's, ${names}! Diese Woche wartet auf euch 🚀`;
  if (total === 1) return `Super Start! Zusammen habt ihr diese Woche 1 Punkt!`;
  if (total < 10) return `Super Start! Zusammen habt ihr diese Woche ${total} Punkte!`;
  if (total < 30) return `Starkes Team! Zusammen ${total} Punkte diese Woche!`;
  return `Wahnsinn! Zusammen habt ihr diese Woche ${total} Punkte! 🎉`;
}

export const fmtDate = (ts: number) =>
  new Date(ts).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' }) +
  ', ' +
  new Date(ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

export const CATEGORY_INFO: Record<Category, { label: string; emoji: string; color: string }> = {
  lernen: { label: 'Lernen', emoji: '📚', color: '#6366f1' },
  haushalt: { label: 'Haushalt', emoji: '🏠', color: '#f97316' },
  allgemein: { label: 'Allgemeines', emoji: '🌟', color: '#14b8a6' },
  bonus: { label: 'Bonus', emoji: '🎁', color: '#ec4899' },
};

// ---------- Echte Belohnungen pro Meilenstein ----------
export function rewardsOf(data: AppData, kid: Kid) {
  const dates = milestoneDates(approvedOf(data, kid.id), data.settings.milestoneSize);
  const given = (data.rewards ?? []).filter((r) => r.kidId === kid.id);
  const givenLevels = new Set(given.map((r) => r.level));
  const owed = dates.map((at, i) => ({ level: i + 1, at, m: milestone(i + 1) })).filter((x) => !givenLevels.has(x.level));
  return { owed, given: [...given].sort((a, b) => b.givenAt - a.givenAt), reached: dates.length };
}

export const openRewardCount = (data: AppData) => data.kids.reduce((n, k) => n + rewardsOf(data, k).owed.length, 0);
