export type Category = 'lernen' | 'haushalt' | 'allgemein' | 'bonus';
export type EntryStatus = 'pending' | 'approved' | 'rejected' | 'undone';

export interface Kid {
  id: string;
  name: string;
  color: string; // Hauptfarbe
  avatar: string; // Emoji
  order: number;
  /** Echte Belohnung für jeden erreichten Meilenstein */
  reward?: { title: string; emoji: string };
}

/** Ein eigenes, hochgeladenes Bild-Icon (verkleinert, als data-URL). Verweis darauf: "img:<id>" */
export interface IconImage {
  id: string;
  data: string;
  createdAt: number;
}

/** Eine übergebene Belohnung (Meilenstein Nr. `level` eines Kindes) */
export interface RewardRecord {
  id: string; // `${kidId}-${level}`
  kidId: string;
  level: number;
  title: string;
  emoji: string;
  givenAt: number;
}

export interface Task {
  id: string;
  title: string;
  emoji: string;
  points: number;
  category: Category;
  /** Markiert Noten-Aufgaben für Abzeichen ("Erste gute Note", "Einser") */
  grade?: number;
  order: number;
  /** Optional nur für bestimmte Kinder sichtbar (leer = alle) */
  kidIds?: string[];
}

export interface Entry {
  id: string;
  kidId: string;
  taskId: string | null; // null = Bonus
  title: string;
  emoji: string;
  points: number;
  category: Category;
  grade?: number;
  note?: string;
  status: EntryStatus;
  createdAt: number;
  /** Zeitpunkt, ab dem der Eintrag zählt (Bestätigung) */
  approvedAt?: number;
  changedAt: number;
}

export type MonitorTheme = 'auto' | 'hell' | 'dunkel';
/** Was der Übersichts-Monitor zeigt: abwechselnd, nur Punkte oder nur Stundenplan */
export type MonitorPlan = 'wechsel' | 'punkte' | 'plan';

/** Eine Zeile im Stundenplan: Unterrichtsstunde oder Pause */
export interface Period {
  id: string;
  label: string; // "1. Stunde" / "Hofpause"
  start: string; // "07:45"
  end: string; // "08:45"
  pause?: boolean;
}

export interface Lesson {
  subject: string;
  teacher?: string;
}

/** Wochen-Stundenplan eines Kindes (Dokument-ID = Kind-ID) */
export interface Timetable {
  id: string;
  kidId: string;
  title?: string; // z. B. "Klasse M9 · 1. Klasse"
  validFrom?: string; // "2026-11-09"
  legend?: string;
  periods: Period[];
  /** Montag bis Freitag (Index 0–4), je Stunden-ID → Fach. Fehlt = frei */
  days: Record<string, Lesson>[];
  changedAt: number;
}

/** Einmalige Änderung an einem Tag: Ausfall, Vertretung, Hinweis oder ganzer Tag frei */
export type ChangeKind = 'ausfall' | 'vertretung' | 'info' | 'frei';
export interface PlanChange {
  id: string;
  kidId: string;
  date: string; // "2026-12-07"
  periodId?: string; // leer = ganzer Tag
  kind: ChangeKind;
  subject?: string;
  teacher?: string;
  note?: string;
  createdAt: number;
}

export interface Settings {
  pinHash: string;
  requireApproval: boolean;
  sound: boolean;
  milestoneSize: number;
  monitorTheme: MonitorTheme;
  /** Abends ab dieser Stunde dunkel (bei "auto") */
  darkFrom: number;
  darkUntil: number;
  monitorPlan: MonitorPlan;
  /** Sekunden pro Ansicht beim Wechseln */
  monitorPlanSek: number;
}

export interface AppData {
  kids: Kid[];
  tasks: Task[];
  entries: Entry[];
  rewards: RewardRecord[];
  icons: IconImage[];
  timetables: Timetable[];
  changes: PlanChange[];
  settings: Settings;
}
