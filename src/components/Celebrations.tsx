import { AnimatePresence, motion } from 'framer-motion';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useStore } from '../data/store';
import { burst, fireworks, rewardEffects } from '../fx/confetti';
import { playBadge, playFanfare, playPoint, playReward, tierOf, type RewardTier } from '../fx/sound';
import { badgesOf, milestone, progressOf, type BadgeDef, type MilestoneInfo } from '../logic/points';
import type { Entry, Kid, Task } from '../types';
import { Avatar } from './Avatar';
import { BadgeIcon, Medal } from './Medal';
import { TaskIcon } from './TaskIcon';
import { DEFAULT_REWARD } from '../data/defaults';

type Celebration =
  | { id: string; kind: 'pop'; kid: Kid; points: number; emoji: string; tier: RewardTier; word: string; x: number; y: number; pending?: boolean }
  | { id: string; kind: 'milestone'; kid: Kid; m: MilestoneInfo; toGo: number; next: MilestoneInfo }
  | { id: string; kind: 'badge'; kid: Kid; badge: BadgeDef };

const DURATION = { pop: 1700, milestone: 9000, badge: 5000 };
const POP_MS: Record<RewardTier, number> = { 1: 1500, 2: 2000, 3: 2700, 10: 3800 };

const WORDS: Record<RewardTier, string[]> = {
  1: ['Super!', 'Klasse!', 'Spitze!', 'Toll gemacht!', 'Juhu!', 'Prima!'],
  2: ['Wow, stark!', 'Mega!', 'Richtig gut!', 'Bravo!'],
  3: ['Fantastisch!', 'Großartig!', 'Du rockst!', 'Hammer!'],
  10: ['WELTKLASSE!', 'UNGLAUBLICH!', 'CHAMPION!', 'SENSATIONELL!'],
};
const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];

type Ctx = { setQuiet(v: boolean): void; celebrateTap(kid: Kid, task: Task, entryId: string, pending: boolean, el: Element | null): void };
const Ctx = createContext<Ctx>({ setQuiet: () => {}, celebrateTap: () => {} });
export const useCelebrations = () => useContext(Ctx);

/**
 * Beobachtet alle bestätigten Einträge. Kommt ein neuer hinzu (egal von welchem Gerät),
 * gibt es Konfetti, Sound, Zahl-Plopp – und ggf. Meilenstein- oder Abzeichen-Feier.
 */
export function CelebrationProvider({ children }: { children: ReactNode }) {
  const { data, ready } = useStore();
  const seen = useRef<Set<string> | null>(null);
  const [queue, setQueue] = useState<Celebration[]>([]);
  const quiet = useRef(false);
  const setQuiet = useCallback((v: boolean) => void (quiet.current = v), []);
  // Einträge, die auf diesem Gerät schon beim Antippen gefeiert wurden
  const tapped = useRef(new Set<string>());

  /** Belohnung sofort beim Antippen einer Aufgabe – gestaffelt nach Punkten */
  const celebrateTap = useCallback((kid: Kid, task: Task, entryId: string, pending: boolean, el: Element | null) => {
    if (!pending) tapped.current.add(entryId);
    let x = 0.5;
    let y = 0.5;
    if (el) {
      const r = el.getBoundingClientRect();
      x = (r.left + r.width / 2) / window.innerWidth;
      y = (r.top + r.height / 2) / window.innerHeight;
    }
    const tier = tierOf(task.points);
    const pop: Celebration = { id: 't' + entryId, kind: 'pop', kid, points: task.points, emoji: task.emoji, tier, word: pick(WORDS[tier]), x, y, pending };
    // Antippen geht vor: an den Anfang der Warteschlange (hinter eine laufende Feier)
    setQueue((q) => (q.length ? [q[0], pop, ...q.slice(1)] : [pop]));
  }, []);

  useEffect(() => {
    if (!ready) return;
    const approved = data.entries.filter((e) => e.status === 'approved');
    if (!seen.current) {
      seen.current = new Set(approved.map((e) => e.id));
      return;
    }
    const fresh = approved.filter((e) => !seen.current!.has(e.id));
    if (!fresh.length) return;
    fresh.forEach((e) => seen.current!.add(e.id));
    const recent = fresh.filter((e) => Date.now() - e.changedAt < 5 * 60_000);
    if (!recent.length) return;

    if (quiet.current) {
      playPoint();
      burst(0.5, 0.4);
      return;
    }

    const add: Celebration[] = [];
    const size = data.settings.milestoneSize;
    for (const kid of data.kids) {
      const mine = recent.filter((e) => e.kidId === kid.id);
      if (!mine.length) continue;
      const newIds = new Set(mine.map((e) => e.id));
      const all = approved.filter((e) => e.kidId === kid.id).sort((a, b) => a.createdAt - b.createdAt);
      const before = all.filter((e) => !newIds.has(e.id));
      const sum = (l: Entry[]) => l.reduce((s, e) => s + e.points, 0);
      const pts = sum(mine.filter((e) => !tapped.current.has(e.id)));
      if (pts > 0) {
        const tier = tierOf(pts);
        add.push({ id: 'p' + mine[0].id, kind: 'pop', kid, points: pts, emoji: mine[mine.length - 1].emoji, tier, word: pick(WORDS[tier]), x: 0.5, y: 0.45 });
      }
      const lvBefore = Math.floor(sum(before) / size);
      const after = progressOf(sum(all), size);
      if (after.level > lvBefore) {
        add.push({ id: 'm' + mine[0].id, kind: 'milestone', kid, m: milestone(after.level), toGo: after.toGo, next: after.next });
      }
      const had = badgesOf(before);
      for (const u of badgesOf(all).unlocked) {
        if (!had.has(u.def.id)) add.push({ id: 'b' + u.def.id + kid.id, kind: 'badge', kid, badge: u.def });
      }
    }
    setQueue((q) => [...q, ...add]);
  }, [data, ready]);

  const current = queue[0];

  useEffect(() => {
    if (!current) return;
    if (current.kind === 'pop') {
      playReward(current.tier);
      rewardEffects(current.tier, current.x, current.y, current.kid.color);
    } else if (current.kind === 'milestone') {
      playFanfare();
      fireworks(3500, [...current.m.tier.colors, current.kid.color, '#ffffff']);
    } else {
      playBadge();
      burst(0.5, 0.4, current.badge.color, 1.4);
    }
    const ms = current.kind === 'pop' ? POP_MS[current.tier] : DURATION[current.kind];
    const t = setTimeout(() => setQueue((q) => q.slice(1)), ms);
    return () => clearTimeout(t);
  }, [current]);

  const close = () => setQueue((q) => q.slice(1));

  return (
    <Ctx.Provider value={{ setQuiet, celebrateTap }}>
      {children}
      <AnimatePresence mode="wait">
        {current?.kind === 'pop' && <Pop key={current.id} c={current} />}
        {current?.kind === 'milestone' && <MilestoneOverlay key={current.id} c={current} onClose={close} />}
        {current?.kind === 'badge' && <BadgeOverlay key={current.id} c={current} onClose={close} />}
      </AnimatePresence>
    </Ctx.Provider>
  );
}

function Pop({ c }: { c: Extract<Celebration, { kind: 'pop' }> }) {
  const big = c.tier === 10;
  return (
    <motion.div className="pop-layer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.25 } }}>
      {c.tier >= 3 && (
        <motion.div
          className={'pop-rays' + (big ? ' big' : '')}
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1, rotate: 360 }}
          transition={{ scale: { type: 'spring', stiffness: 120, damping: 12 }, rotate: { duration: big ? 8 : 12, ease: 'linear', repeat: Infinity } }}
        />
      )}
      <motion.div
        className={'pop pop-t' + c.tier}
        style={{ ['--kid' as string]: c.kid.color }}
        initial={{ scale: 0.2, y: 60, rotate: -12 }}
        animate={big ? { scale: [0.2, 1.35, 1], y: 0, rotate: [-12, 6, 0] } : { scale: 1, y: 0, rotate: 0 }}
        exit={{ scale: 1.4, y: -120, opacity: 0, transition: { duration: 0.3 } }}
        transition={big ? { duration: 0.7, ease: 'easeOut' } : { type: 'spring', stiffness: 300, damping: 12 }}
      >
        <div className="pop-word">{c.word}</div>
        <div className="pop-emoji">
          <TaskIcon icon={c.emoji} />
        </div>
        <motion.div
          className="pop-num"
          animate={c.tier >= 2 ? { scale: [1, 1.12, 1] } : undefined}
          transition={{ repeat: Infinity, duration: 0.9, delay: 0.4 }}
        >
          +{c.points}
        </motion.div>
        <div className="pop-name">
          <TaskIcon icon={c.kid.avatar} /> {c.kid.name}
        </div>
        {c.pending && <div className="pop-pending">⏳ Mama oder Papa bestätigen gleich</div>}
        {c.tier === 10 && (
          <>
            <i className="spark s1">✦</i>
            <i className="spark s2">✦</i>
            <i className="spark s3">✦</i>
          </>
        )}
      </motion.div>
    </motion.div>
  );
}

function Rays({ colors }: { colors: [string, string] }) {
  return (
    <motion.div
      className="rays"
      style={{ background: `repeating-conic-gradient(from 0deg, ${colors[0]}55 0deg 10deg, transparent 10deg 20deg)` }}
      animate={{ rotate: 360 }}
      transition={{ duration: 30, repeat: Infinity, ease: 'linear' }}
    />
  );
}

function MilestoneOverlay({ c, onClose }: { c: Extract<Celebration, { kind: 'milestone' }>; onClose(): void }) {
  const [a, b] = c.m.tier.colors;
  return (
    <motion.div
      className="celebrate"
      onClick={onClose}
      style={{ background: `radial-gradient(circle at 50% 40%, ${a} 0%, ${b} 55%, #1e1b4b 120%)` }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.1 }}
    >
      <Rays colors={c.m.tier.colors} />
      <motion.div className="celebrate-title" initial={{ y: -80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2, type: 'spring' }}>
        Meilenstein erreicht!
      </motion.div>
      <motion.div
        initial={{ scale: 0, rotate: -540 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 80, damping: 10, delay: 0.3 }}
        className="celebrate-medal"
      >
        <Medal m={c.m} size={Math.min(190, Math.round(window.innerHeight * 0.17))} />
      </motion.div>
      <motion.div className="celebrate-sub" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.9 }}>
        <Avatar kid={c.kid} size={56} /> <span>{c.kid.name} ist jetzt</span>
        <strong>{c.m.label}</strong>
      </motion.div>
      <motion.div
        className="celebrate-reward"
        initial={{ scale: 0, rotate: -10 }}
        animate={{ scale: [0, 1.15, 1], rotate: [-10, 4, 0] }}
        transition={{ delay: 1.3, duration: 0.7 }}
      >
        <span className="cr-label">🎁 Deine Belohnung:</span>
        <span className="cr-item">
          <motion.span className="cr-icon" animate={{ rotate: [0, -8, 8, 0], y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: 1.6, delay: 2 }}>
            <TaskIcon icon={(c.kid.reward ?? DEFAULT_REWARD).emoji} />
          </motion.span>
          {(c.kid.reward ?? DEFAULT_REWARD).title}!
        </span>
      </motion.div>
      <motion.div className="celebrate-next" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.1 }}>
        🎯 Nächstes Ziel: noch {c.toGo} Punkte bis {c.next.label}
      </motion.div>
      <div className="celebrate-hint">Tippen zum Weitermachen</div>
    </motion.div>
  );
}

function BadgeOverlay({ c, onClose }: { c: Extract<Celebration, { kind: 'badge' }>; onClose(): void }) {
  return (
    <motion.div className="celebrate badge-bg" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div
        className="badge-card"
        style={{ ['--badge-color' as string]: c.badge.color }}
        initial={{ scale: 0.3, rotateY: 180 }}
        animate={{ scale: 1, rotateY: 0 }}
        exit={{ scale: 0.6, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 120, damping: 12 }}
      >
        <div className="badge-card-top">Neues Abzeichen!</div>
        <motion.div animate={{ rotate: [0, -8, 8, 0], scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, duration: 2 }}>
          <BadgeIcon emoji={c.badge.emoji} color={c.badge.color} size={150} />
        </motion.div>
        <div className="badge-card-name">{c.badge.name}</div>
        <div className="badge-card-desc">{c.badge.desc}</div>
        <div className="badge-card-kid">
          <TaskIcon icon={c.kid.avatar} /> {c.kid.name}
        </div>
      </motion.div>
    </motion.div>
  );
}
