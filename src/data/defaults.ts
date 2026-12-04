import type { AppData, Kid, Settings, Task } from '../types';

// SHA-256 der Eltern-PIN
export const DEFAULT_PIN_HASH = '40e485376e18da6155ec4830fe17aed6d527b3e7fc0d4bb69f7f70c9c9b52f9e';

export const DEFAULT_REWARD = { title: 'Match Attax Booster', emoji: 'icon:booster' };

export const defaultKids: Kid[] = [
  { id: 'elia', name: 'Eliah', color: '#3b82f6', avatar: '🦁', order: 0, reward: { ...DEFAULT_REWARD } },
  { id: 'levi', name: 'Levi', color: '#22c55e', avatar: '🐸', order: 1, reward: { ...DEFAULT_REWARD } },
];

let o = 0;
const t = (id: string, title: string, emoji: string, points: number, category: Task['category'], grade?: number): Task => ({
  id, title, emoji, points, category, grade, order: o++,
});

export const defaultTasks: Task[] = [
  t('lernen30', '30 Min. lernen', '📚', 2, 'lernen'),
  t('haupt1', 'Note 1 Hauptfach', '🥇', 12, 'lernen', 1),
  t('haupt2', 'Note 2 Hauptfach', '🥈', 6, 'lernen', 2),
  t('haupt3', 'Note 3 Hauptfach', '🥉', 3, 'lernen', 3),
  t('neben1', 'Note 1 Nebenfach', '⭐', 6, 'lernen', 1),
  t('neben2', 'Note 2 Nebenfach', '✨', 4, 'lernen', 2),
  t('spuelmaschine', 'Spülmaschine ausräumen', '🍽️', 1, 'haushalt'),
  t('treppe', 'Treppe putzen', 'icon:treppe', 1, 'haushalt'),
  t('muell', 'Müll rausbringen', '🗑️', 1, 'haushalt'),
  t('kinderzimmer', 'Kinderzimmer aufräumen', '🧸', 1, 'haushalt'),
  t('muelltonne', 'Mülltonne raus oder rein', '🚛', 1, 'haushalt'),
  t('fegen', 'Fegen / Laub wegmachen', '🍂', 1, 'haushalt'),
  t('staubsaugen', 'Staubsaugen', 'icon:staubsauger', 1, 'haushalt'),
  t('putzen10', '10 Min. putzen', '🧽', 1, 'haushalt'),
];

export const defaultSettings: Settings = {
  pinHash: DEFAULT_PIN_HASH,
  requireApproval: true,
  sound: true,
  milestoneSize: 12,
  monitorTheme: 'auto',
  darkFrom: 19,
  darkUntil: 7,
  monitorPlan: 'wechsel',
  monitorPlanSek: 30,
};

export function createDefaultData(): AppData {
  return {
    kids: defaultKids.map((k) => ({ ...k })),
    tasks: defaultTasks.map((x) => ({ ...x })),
    entries: [],
    rewards: [],
    icons: [],
    timetables: [],
    changes: [],
    settings: { ...defaultSettings },
  };
}

export const KID_COLORS = ['#3b82f6', '#22c55e', '#f97316', '#a855f7', '#ec4899', '#ef4444', '#14b8a6', '#eab308'];
export const AVATARS = ['🦁', '🐸', '🐯', '🐼', '🦊', '🐶', '🐱', '🐵', '🦄', '🐲', '🦖', '🐙', '🚀', '⚽', '🤖', '🦈', '🐻', '🐧', '🦉', '🐝'];
export const TASK_EMOJIS = ['📚', '✏️', '📖', '🧮', '🎻', '🎹', '🥇', '🥈', '🥉', '⭐', '✨', '🍽️', '🧹', '🗑️', '🧺', '🛏️', '🧽', '🪴', '🍂', '🪜', '🚛', '🐕', '🚲', '🦷', '👕', '🥕', '🛒', '🧸', '🎁', '💪', '❤️'];
