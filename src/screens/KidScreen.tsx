import { AnimatePresence, motion, useScroll, useTransform } from 'framer-motion';
import { useRef, useState } from 'react';
import { useCompact } from '../ui/useCompact';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useStore } from '../data/store';
import {
  BADGES,
  CATEGORY_INFO,
  approvedOf,
  badgesOf,
  buckets,
  fmtDate,
  milestone,
  milestoneDates,
  progressOf,
  rewardsOf,
  streaks,
  sumIn,
  teamMessage,
  teamWeek,
  type Range,
} from '../logic/points';
import { Avatar } from '../components/Avatar';
import { Ring } from '../components/Ring';
import { CountUp } from '../components/CountUp';
import { BadgeIcon, Medal } from '../components/Medal';
import { Donut, Legend, StackedBars } from '../components/Charts';
import { useCelebrations } from '../components/Celebrations';
import type { AppData, Category, Kid, Task } from '../types';
import { TaskIcon } from '../components/TaskIcon';
import { DEFAULT_REWARD } from '../data/defaults';

type Tab = 'aufgaben' | 'trophaeen' | 'statistik';

export function KidScreen() {
  const { id } = useParams();
  const { data, ready } = useStore();
  const [tab, setTab] = useState<Tab>('aufgaben');
  const compact = useCompact();
  // Nur der Mittelteil scrollt; Kopf (Name + Punkte) und Tab-Leiste bleiben fest.
  const scrollRef = useRef<HTMLDivElement>(null);
  const { scrollY } = useScroll({ container: scrollRef });
  const shrink = useTransform(scrollY, [0, 140], [0, 1], { clamp: true });
  const avatarScale = useTransform(shrink, [0, 1], [1, 0.74]);
  const nameSize = useTransform(shrink, (v) => `${2.2 - 0.7 * v}rem`);
  const headPad = useTransform(shrink, (v) => `${10 - 4 * v}px`);
  const headShadow = useTransform(shrink, (v) => `0 6px 24px rgba(60,40,140,${0.16 * v})`);
  const miniOpacity = useTransform(scrollY, [70, 150], [0, 1], { clamp: true });
  const miniScale = useTransform(scrollY, [70, 150], [0.6, 1], { clamp: true });
  const heroScale = useTransform(scrollY, [0, 200], [1, 0.72], { clamp: true });
  const heroOpacity = useTransform(scrollY, [0, 170], [1, 0], { clamp: true });
  const kid = data.kids.find((k) => k.id === id);
  if (!kid) return ready ? <Navigate to="/" replace /> : null;

  const entries = approvedOf(data, kid.id);
  const total = entries.reduce((s, e) => s + e.points, 0);
  const p = progressOf(total, data.settings.milestoneSize);
  const st = streaks(entries);
  const reward = kid.reward ?? DEFAULT_REWARD;

  return (
    <div className="screen kid" style={{ ['--kid' as string]: kid.color }}>
      <motion.header className="kid-head" style={{ boxShadow: headShadow, paddingBottom: headPad }}>
        <div className="kid-head-in">
          <Link to="/" className="round-btn" aria-label="Zurück">
            🏠
          </Link>
          <motion.div style={{ scale: avatarScale }}>
            <Avatar kid={kid} size={54} />
          </motion.div>
          <motion.h2 style={{ fontSize: nameSize }}>{kid.name}</motion.h2>
          <motion.div className="head-points" style={{ opacity: miniOpacity, scale: miniScale }} aria-label={`${total} Punkte`}>
            <Ring ratio={p.ratio} size={54} stroke={7} color={kid.color} color2="#ffd60a">
              <CountUp value={total} className="head-num" />
            </Ring>
          </motion.div>
        </div>
      </motion.header>

      <div className="kid-scroll" ref={scrollRef}>
      <motion.section className="kid-hero" style={{ scale: heroScale, opacity: heroOpacity }}>
        <Ring ratio={p.ratio} size={compact ? 150 : 200} stroke={compact ? 19 : 24} color={kid.color} color2="#ffd60a" pulse>
          <CountUp value={total} className="hero-num" />
          <div className="hero-unit">Punkte</div>
        </Ring>
        <div className="hero-side">
          <div className="hero-goal">
            <div className="goal-medal goal-reward-icon">
              <TaskIcon icon={reward.emoji} />
            </div>
            <div>
              <b>Noch {p.toGo} ⭐</b>
              <span>bis {reward.title}</span>
            </div>
          </div>
          {st.current > 0 && (
            <motion.div className="streak-chip" initial={{ scale: 0 }} animate={{ scale: 1 }} title="Tage in Folge">
              🔥 {st.current} {st.current === 1 ? 'Tag' : 'Tage'} in Folge
            </motion.div>
          )}
        </div>
      </motion.section>

      <AnimatePresence mode="wait">
        <motion.main key={tab} className="kid-body" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} transition={{ duration: 0.2 }}>
          {tab === 'aufgaben' && <TasksTab kid={kid} />}
          {tab === 'trophaeen' && <TrophyTab kid={kid} data={data} />}
          {tab === 'statistik' && <StatsTab kid={kid} data={data} />}
        </motion.main>
      </AnimatePresence>
      </div>

      <nav className="tabbar">
        {(
          [
            ['aufgaben', '🎯', 'Aufgaben'],
            ['trophaeen', '🏆', 'Trophäen'],
            ['statistik', '📊', 'Statistik'],
          ] as const
        ).map(([t, icon, label]) => (
          <button key={t} className={tab === t ? 'on' : ''} onClick={() => { setTab(t); scrollRef.current?.scrollTo({ top: 0 }); }}>
            <span className="tab-icon">{icon}</span>
            <span>{label}</span>
            {tab === t && <motion.i layoutId="tab-dot" className="tab-dot" />}
          </button>
        ))}
      </nav>
    </div>
  );
}

// ---------------- Aufgaben ----------------
/** Punkte-Blase: +1 normal, ab +2 Silberrand, ab +3 Goldrand, ab +10 ganz in Gold mit Funkeln */
function PointsBubble({ points }: { points: number }) {
  const tier = points >= 10 ? 'pts-gold-full' : points >= 3 ? 'pts-gold' : points >= 2 ? 'pts-silver' : '';
  return (
    <span className={'task-pts ' + tier}>
      +{points}
      {points >= 10 && (
        <>
          <i className="spark s1">✦</i>
          <i className="spark s2">✦</i>
          <i className="spark s3">✦</i>
        </>
      )}
    </span>
  );
}

function TasksTab({ kid }: { kid: Kid }) {
  const { data, addTaskEntry } = useStore();
  const { celebrateTap } = useCelebrations();
  const cooldown = useRef<Record<string, number>>({});
  const tasks = data.tasks.filter((t) => !t.kidIds?.length || t.kidIds.includes(kid.id)).sort((a, b) => a.order - b.order);
  const pending = data.entries.filter((e) => e.kidId === kid.id && e.status === 'pending').sort((a, b) => b.createdAt - a.createdAt);

  const tap = (t: Task, el: HTMLElement) => {
    const now = Date.now();
    if ((cooldown.current[t.id] ?? 0) > now) return;
    cooldown.current[t.id] = now + 1500;
    el.animate([{ transform: 'scale(.88)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 450, easing: 'cubic-bezier(.3,1.6,.5,1)' });
    const e = addTaskEntry(kid.id, t);
    // Belohnung sofort – auch wenn Mama/Papa noch bestätigen müssen
    celebrateTap(kid, t, e.id, e.status === 'pending', el);
  };

  const groups: Category[] = ['lernen', 'haushalt', 'allgemein'];
  return (
    <>
      {pending.length > 0 && (
        <div className="pending-row">
          <span className="pending-label">⏳ Wartet:</span>
          <AnimatePresence>
            {pending.map((e) => (
              <motion.span key={e.id} className="pending-chip" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} layout>
                <TaskIcon icon={e.emoji} /> +{e.points}
              </motion.span>
            ))}
          </AnimatePresence>
        </div>
      )}
      {groups.map((g) => {
        const list = tasks.filter((t) => t.category === g);
        if (!list.length) return null;
        return (
          <section key={g} className="task-group">
            <h3>
              {CATEGORY_INFO[g].emoji} {CATEGORY_INFO[g].label}
            </h3>
            <div className="task-grid">
              {list.map((t, i) => (
                <motion.button
                  key={t.id}
                  className="task-btn"
                  style={{ ['--cat' as string]: CATEGORY_INFO[g].color }}
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: i * 0.04, type: 'spring', stiffness: 260, damping: 16 }}
                  whileHover={{ y: -4 }}
                  onClick={(ev) => tap(t, ev.currentTarget)}
                >
                  <span className="task-emoji"><TaskIcon icon={t.emoji} /></span>
                  <span className="task-title">{t.title}</span>
                  <PointsBubble points={t.points} />
                </motion.button>
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}

// ---------------- Trophäen ----------------
function RewardShelf({ kid, data }: { kid: Kid; data: AppData }) {
  const r = rewardsOf(data, kid);
  const reward = kid.reward ?? DEFAULT_REWARD;
  const p = progressOf(approvedOf(data, kid.id).reduce((s, e) => s + e.points, 0), data.settings.milestoneSize);
  return (
    <section className="shelf reward-shelf">
      <h3>🎁 Meine Belohnungen</h3>
      <div className="reward-next">
        <span className="rn-icon">
          <TaskIcon icon={reward.emoji} />
        </span>
        <div>
          <b>{reward.title}</b>
          <span>
            gibt es bei jedem Meilenstein · noch <b>{p.toGo}</b> ⭐
          </span>
        </div>
      </div>
      {r.owed.length > 0 && (
        <motion.div className="reward-owed" initial={{ scale: 0.8 }} animate={{ scale: [0.8, 1.05, 1] }}>
          🎉 {r.owed.length === 1 ? 'Eine Belohnung wartet' : `${r.owed.length} Belohnungen warten`} auf dich! Sag Mama oder Papa Bescheid.
        </motion.div>
      )}
      {r.given.length > 0 && (
        <div className="reward-given">
          {r.given.map((g) => (
            <span key={g.id} className="rg-item" title={new Date(g.givenAt).toLocaleDateString('de-DE')}>
              <TaskIcon icon={g.emoji} /> <small>{new Date(g.givenAt).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })}</small>
            </span>
          ))}
        </div>
      )}
      {r.given.length === 0 && r.owed.length === 0 && <p className="hint">Sammle {data.settings.milestoneSize} Punkte für deine erste Belohnung!</p>}
    </section>
  );
}

function TrophyTab({ kid, data }: { kid: Kid; data: AppData }) {
  const entries = approvedOf(data, kid.id);
  const dates = milestoneDates(entries, data.settings.milestoneSize);
  const b = badgesOf(entries);
  const earned = dates.map((at, i) => ({ m: milestone(i + 1), at }));
  const upcoming = [1, 2, 3].map((n) => milestone(earned.length + n));
  return (
    <>
      <RewardShelf kid={kid} data={data} />
      <section className="shelf">
        <h3>🏅 Meilensteine ({earned.length})</h3>
        <div className="medal-grid">
          {[...earned].reverse().map(({ m, at }, i) => (
            <motion.div key={m.level} className="medal-cell" initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: Math.min(i, 12) * 0.05, type: 'spring' }}>
              <Medal m={m} size={74} />
              <b>{m.label}</b>
              <small>{new Date(at).toLocaleDateString('de-DE')}</small>
            </motion.div>
          ))}
          {upcoming.map((m) => (
            <div key={'u' + m.level} className="medal-cell dim">
              <Medal m={m} size={74} locked />
              <b>{m.label}</b>
              <small>{m.level * data.settings.milestoneSize} Punkte</small>
            </div>
          ))}
        </div>
      </section>
      <section className="shelf">
        <h3>
          🎖️ Abzeichen ({b.unlocked.length}/{BADGES.length})
        </h3>
        <div className="badge-grid">
          {BADGES.map((def, i) => {
            const got = b.unlocked.find((u) => u.def.id === def.id);
            const pr = def.progress?.(b.counters);
            return (
              <motion.div key={def.id} className={'badge-cell' + (got ? '' : ' dim')} initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.03 }}>
                <BadgeIcon emoji={def.emoji} color={def.color} size={72} locked={!got} />
                <b>{def.name}</b>
                <small>{got ? new Date(got.at).toLocaleDateString('de-DE') : def.desc}</small>
                {!got && pr && (
                  <div className="mini-bar">
                    <i style={{ width: `${Math.min(100, (pr[0] / pr[1]) * 100)}%`, background: def.color }} />
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
      </section>
    </>
  );
}

// ---------------- Statistik ----------------
function StatsTab({ kid, data }: { kid: Kid; data: AppData }) {
  const [range, setRange] = useState<Range>('tag');
  const bs = buckets(range);
  const kids = [...data.kids].sort((a, b) => a.order - b.order);
  const series = kids.map((k) => {
    const list = approvedOf(data, k.id);
    return { label: k.name, color: k.color, values: bs.map((b) => sumIn(list, b.start, b.end)) };
  });
  const mine = approvedOf(data, kid.id);
  const cats = (['lernen', 'haushalt', 'allgemein', 'bonus'] as Category[]).map((c) => ({
    label: CATEGORY_INFO[c].label,
    color: CATEGORY_INFO[c].color,
    value: mine.filter((e) => e.category === c).reduce((s, e) => s + e.points, 0),
  }));
  const tw = teamWeek(data);
  const history = data.entries.filter((e) => e.kidId === kid.id).sort((a, b) => b.createdAt - a.createdAt).slice(0, 60);
  const st = streaks(mine);

  return (
    <>
      <section className="card team-card">
        <div className="team-big">🤝 {teamMessage(tw.total, kids)}</div>
        <div className="seg">
          {(
            [
              ['tag', 'Tage'],
              ['woche', 'Wochen'],
              ['monat', 'Monate'],
            ] as const
          ).map(([r, l]) => (
            <button key={r} className={range === r ? 'on' : ''} onClick={() => setRange(r)}>
              {l}
            </button>
          ))}
        </div>
        <StackedBars key={range} labels={bs.map((b) => b.label)} series={series} height={170} />
        <Legend items={series} />
      </section>

      <section className="card split-card">
        <h3>Wofür hast du Punkte bekommen?</h3>
        <div className="split">
          <Donut
            parts={cats}
            size={170}
            center={
              <>
                <b>{mine.length}</b>
                <small>Aufgaben</small>
              </>
            }
          />
          <div className="split-list">
            {cats.map((c) => (
              <div key={c.label}>
                <i style={{ background: c.color }} /> {c.label} <b>{c.value}</b>
              </div>
            ))}
            <div className="streak-line">
              🔥 Rekord: <b>{st.best}</b> {st.best === 1 ? 'Tag' : 'Tage'} in Folge
            </div>
          </div>
        </div>
      </section>

      <section className="card">
        <h3>📜 Verlauf</h3>
        <ul className="history">
          {history.length === 0 && <li className="empty">Noch nichts – tipp auf eine Aufgabe! 🚀</li>}
          {history.map((e) => (
            <li key={e.id} className={'h-' + e.status}>
              <span className="h-emoji"><TaskIcon icon={e.emoji} /></span>
              <span className="h-title">
                {e.title}
                <small>{fmtDate(e.createdAt)}</small>
              </span>
              <span className="h-pts">
                {e.status === 'pending' ? '⏳' : e.status === 'approved' ? '' : '✖'} {e.status === 'approved' ? '+' : ''}
                {e.points}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
