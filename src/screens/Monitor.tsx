import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { monitorOnly } from '../data/env';
import { useStore } from '../data/store';
import { approvedOf, awardsOf, progressOf, rewardsOf, streaks, teamMessage, teamWeek } from '../logic/points';
import { TaskIcon } from '../components/TaskIcon';
import { DEFAULT_REWARD } from '../data/defaults';
import { Avatar } from '../components/Avatar';
import { Ring } from '../components/Ring';
import { CountUp } from '../components/CountUp';
import { BadgeIcon, Medal } from '../components/Medal';
import { FloatingStars } from '../components/FloatingStars';
import { SyncBadge } from '../components/SyncBadge';
import { playTick } from '../fx/sound';
import { burstFromElement } from '../fx/confetti';
import type { AppData, Kid } from '../types';
import { useCalendar } from '../data/calendar';
import { fmtEventWhen, hasPlans, isFreeEvent, pickDay, timetableFor, upcomingEvents, type CalEvent } from '../logic/plan';
import { DayPlan } from '../components/DayPlan';

/** Stundenplan-Ansicht des Monitors: für jedes Kind der wichtige Schultag, darunter die nächsten Termine */
function PlanBoard({ data, kids, now, events }: { data: AppData; kids: Kid[]; now: number; events: CalEvent[] }) {
  // Nur Kinder mit eingetragenem Stundenplan zeigen
  const shown = kids.filter((k) => timetableFor(data, k).days.some((d) => d && Object.keys(d).length > 0));
  const upcoming = upcomingEvents(events, shown.map((k) => k.id), now, 14).slice(0, 4);
  return (
    <div className="mon-plan">
      <main className="mon-plan-kids" style={{ ['--cols' as string]: Math.max(1, Math.min(shown.length, 3)) }}>
        {shown.map((k) => (
          <DayPlan key={k.id} kid={k} big pick={pickDay(timetableFor(data, k), now, events, data.changes)} changes={data.changes} now={now} />
        ))}
      </main>
      {upcoming.length > 0 && (
        <footer className="mon-events">
          <b>📅 Demnächst</b>
          {upcoming.map((e) => (
            <span key={e.id} className={'mon-event' + (isFreeEvent(e) ? ' free' : '')}>
              <small>{fmtEventWhen(e, now)}</small> {e.title}
              {e.kidIds.length === 1 && shown.length > 1 && <i> · {kids.find((k) => k.id === e.kidIds[0])?.name}</i>}
            </span>
          ))}
        </footer>
      )}
    </div>
  );
}

function useNow(ms = 30_000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

function useViewport() {
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const on = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return vp;
}

/** Hält den Bildschirm wach (Screen Wake Lock API) und holt die Sperre nach Tab-Wechsel zurück. */
function useWakeLock(active: boolean) {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    if (!active) return;
    let lock: any = null;
    let gone = false;
    const req = async () => {
      try {
        lock = await (navigator as any).wakeLock?.request('screen');
        setOk(!!lock);
        lock?.addEventListener?.('release', () => !gone && setOk(false));
      } catch {
        setOk(false);
      }
    };
    const vis = () => document.visibilityState === 'visible' && req();
    req();
    document.addEventListener('visibilitychange', vis);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', vis);
      lock?.release?.();
    };
  }, [active]);
  return ok;
}

export function Monitor({ only }: { only?: 'plan' } = {}) {
  const { data } = useStore();
  const now = useNow();
  const [started, setStarted] = useState(false);
  const [chrome, setChrome] = useState(true);
  // Antippen eines Kindes: Bild hüpft groß heraus – reine Spielerei, ändert nichts
  const [poke, setPoke] = useState<{ id: string; n: number } | null>(null);
  // Antippen der Belohnung: groß in der Mitte zeigen (ca. 2,5 s, Tippen schließt)
  const [shown, setShown] = useState<{ kid: Kid; title: string; emoji: string; toGo: number; n: number } | null>(null);
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => setShown(null), 2600);
    return () => clearTimeout(t);
  }, [shown]);
  const pokeKid = (id: string, color: string, el: Element) => {
    setPoke({ id, n: Date.now() });
    burstFromElement(el, color, 0.45);
    playTick();
  };
  const hideT = useRef<number>();

  // Punkte und Stundenplan: abwechselnd oder fest (Einstellung), Antippen hält die Ansicht 5 Minuten
  // Stundenpläne kommen nur mit Anmeldung vom Server: ohne Anmeldung zeigt der Monitor nur Punkte
  const planAvailable = hasPlans(data);
  const mode = only === 'plan' ? 'plan' : !planAvailable ? 'punkte' : data.settings.monitorPlan ?? 'wechsel';
  const sek = Math.max(10, data.settings.monitorPlanSek || 30);
  const [view, setView] = useState<'punkte' | 'plan'>(mode === 'plan' ? 'plan' : 'punkte');
  const pinned = useRef(0);
  useEffect(() => {
    if (mode !== 'wechsel') {
      setView(mode);
      return;
    }
    const t = setInterval(() => {
      if (Date.now() < pinned.current) return;
      setView((v) => (v === 'punkte' ? 'plan' : 'punkte'));
    }, sek * 1000);
    return () => clearInterval(t);
  }, [mode, sek]);
  const choose = (v: 'punkte' | 'plan') => {
    setView(v);
    pinned.current = Date.now() + 5 * 60e3;
  };
  // Neue Punkte: kurz zu den Punkten wechseln, damit man die Feier sieht
  const approvedCount = data.entries.filter((e) => e.status === 'approved').length;
  const lastCount = useRef(approvedCount);
  useEffect(() => {
    if (approvedCount > lastCount.current && mode !== 'plan') {
      setView('punkte');
      pinned.current = Math.max(pinned.current, Date.now() + 60e3);
    }
    lastCount.current = approvedCount;
  }, [approvedCount, mode]);
  const calendar = useCalendar(data.kids);
  const wake = useWakeLock(true);
  const vp = useViewport();

  const s = data.settings;
  const hour = new Date(now).getHours();
  const autoDark = s.darkFrom > s.darkUntil ? hour >= s.darkFrom || hour < s.darkUntil : hour >= s.darkFrom && hour < s.darkUntil;
  const dark = s.monitorTheme === 'dunkel' || (s.monitorTheme === 'auto' && autoDark);

  const kids = [...data.kids].sort((a, b) => a.order - b.order);
  // Flache Querformate (Handy quer): bis zu 4 Karten nebeneinander statt 2×2
  const oneRow = kids.length <= 4 && vp.h < 520 && vp.w / vp.h > 1.6;
  const team = teamWeek(data, now);

  const showChrome = () => {
    setChrome(true);
    clearTimeout(hideT.current);
    hideT.current = window.setTimeout(() => setChrome(false), 4000);
  };
  useEffect(() => {
    showChrome();
    return () => clearTimeout(hideT.current);
  }, []);

  const start = async () => {
    setStarted(true);
    playTick(); // schaltet Audio frei
    try {
      await document.documentElement.requestFullscreen?.();
    } catch {
      /* iOS: kein Fullscreen – egal */
    }
  };

  return (
    <div className={'screen monitor' + (dark ? ' dark' : '')} onPointerMove={showChrome} onPointerDown={showChrome}>
      <FloatingStars count={dark ? 26 : 16} symbols={dark ? ['✨', '⭐', '·', '🌙'] : ['⭐', '✨', '🌟', '💫']} />
      <div className="mon-glow" />

      <header className="mon-head">
        <div className="mon-clock">
          {new Date(now).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}
          <small>{new Date(now).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</small>
        </div>
        {view === 'punkte' ? (
          <motion.div className="mon-team" key={team.total} initial={{ scale: 0.9 }} animate={{ scale: 1 }}>
            <span>🤝</span> {teamMessage(team.total, kids)}
          </motion.div>
        ) : (
          <motion.div className="mon-team" key="plan" initial={{ scale: 0.9 }} animate={{ scale: 1 }}>
            <span>📅</span> Stundenplan
          </motion.div>
        )}
        {!only && planAvailable && (
        <div className="mon-switch" role="tablist">
          <button className={view === 'punkte' ? 'on' : ''} onClick={() => choose('punkte')} aria-label="Punkte">
            ⭐
          </button>
          <button className={view === 'plan' ? 'on' : ''} onClick={() => choose('plan')} aria-label="Stundenplan">
            📅
          </button>
        </div>
        )}
        {/* Home-Taste fest oben rechts; vom öffentlichen Monitor aus geht es über die Anmeldung in die App */}
        {monitorOnly || only ? (
          <a href="/" className="round-btn mon-home" aria-label="Zur Startseite">
            🏠
          </a>
        ) : (
          <Link to="/" className="round-btn mon-home" aria-label="Zur Startseite">
            🏠
          </Link>
        )}
      </header>

      {view === 'plan' ? (
        <PlanBoard data={data} kids={kids} now={now} events={calendar.events} />
      ) : (
      <main
        className="mon-kids"
        style={{
          ['--cols' as string]: kids.length <= 3 || oneRow ? kids.length : Math.ceil(kids.length / 2),
          ['--rows' as string]: kids.length <= 3 || oneRow ? 1 : 2,
          ['--n' as string]: Math.max(1, kids.length),
        }}
      >
        {kids.map((k, i) => {
          const list = approvedOf(data, k.id);
          const total = list.reduce((a, e) => a + e.points, 0);
          const p = progressOf(total, s.milestoneSize);
          const awards = awardsOf(data, k.id).slice(0, 4);
          const st = streaks(list, now);
          const pending = data.entries.filter((e) => e.kidId === k.id && e.status === 'pending').length;
          const owed = rewardsOf(data, k).owed.length;
          const reward = k.reward ?? DEFAULT_REWARD;
          const weekPts = team.perKid.find((x) => x.kid.id === k.id)?.pts ?? 0;
          return (
            <motion.section
              key={k.id}
              className="mon-kid"
              style={{ ['--kid' as string]: k.color }}
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.15 }}
            >
              <div className="mon-kid-top">
                <motion.div animate={{ y: [0, -6, 0], rotate: [0, -3, 3, 0] }} transition={{ repeat: Infinity, duration: 5 + i, ease: 'easeInOut' }}>
                  <motion.span
                    key={poke?.id === k.id ? poke.n : 'ruhe'}
                    className="mon-avatar mon-avatar-tap"
                    onClick={(e) => pokeKid(k.id, k.color, e.currentTarget)}
                    initial={false}
                    animate={poke?.id === k.id ? { scale: [1, 2.1, 1.7, 1], rotate: [0, -14, 360, 360], x: [0, 50, 40, 0], y: [0, 40, 30, 0] } : { scale: 1 }}
                    transition={{ duration: 1.6, times: [0, 0.25, 0.75, 1], ease: 'easeInOut' }}
                  >
                    <Avatar kid={k} size={86} />
                  </motion.span>
                </motion.div>
                <div>
                  <h2>{k.name}</h2>
                  <div className="mon-chips">
                    {st.current > 0 && <span className="chip">🔥 {st.current} {st.current === 1 ? 'Tag' : 'Tage'}</span>}
                    <span className="chip">📅 {weekPts} diese Woche</span>
                    {pending > 0 && <span className="chip chip-wait">⏳ {pending} wartet</span>}
                  </div>
                </div>
              </div>
              <div className="mon-main">
                <div className="mon-ring">
                  <Ring ratio={p.ratio} size={300} stroke={30} color={k.color} color2="#ffd60a" pulse>
                    <CountUp value={total} className="mon-num" />
                    <div className="mon-unit">Punkte</div>
                  </Ring>
                </div>
                <div
                  className="mon-reward mon-reward-tap"
                  onClick={(e) => {
                    setShown({ kid: k, title: reward.title, emoji: reward.emoji, toGo: p.toGo, n: Date.now() });
                    burstFromElement(e.currentTarget, k.color, 0.5);
                    playTick();
                  }}
                >
                  <div className="mon-reward-label">🎁 Nächste Belohnung</div>
                  <motion.span
                    className="mon-reward-big"
                    animate={{ y: [0, -8, 0], rotate: [0, -5, 5, 0] }}
                    transition={{ repeat: Infinity, duration: 4 + i, ease: 'easeInOut' }}
                  >
                    <TaskIcon icon={reward.emoji} />
                  </motion.span>
                  <div className="mon-reward-title">{reward.title}</div>
                  <div className="mon-reward-togo">
                    Noch <b>{p.toGo}</b> {p.toGo === 1 ? 'Punkt' : 'Punkte'}
                  </div>
                  <div className="mon-reward-bar">
                    <motion.i initial={false} animate={{ width: Math.round(p.ratio * 100) + '%' }} transition={{ duration: 1 }} />
                  </div>
                  {owed > 0 && (
                    <span className="chip chip-reward mon-owed">
                      🎁 {owed > 1 ? `${owed} Belohnungen warten` : 'Belohnung wartet'}!
                    </span>
                  )}
                </div>
              </div>
              <div className="mon-awards">
                <AnimatePresence initial={false}>
                  {awards.map((a) => (
                    <motion.div
                      key={a.kind + (a.milestone?.level ?? a.badge?.id)}
                      layout
                      className="mon-award"
                      initial={{ scale: 0, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0, opacity: 0 }}
                    >
                      {a.kind === 'milestone' ? <Medal m={a.milestone!} size={44} /> : <BadgeIcon emoji={a.badge!.emoji} color={a.badge!.color} size={54} />}
                      <small>{a.kind === 'milestone' ? a.milestone!.label : a.badge!.name}</small>
                    </motion.div>
                  ))}
                  {awards.length === 0 && <div className="mon-award-empty">Die ersten Abzeichen warten! ✨</div>}
                </AnimatePresence>
              </div>
            </motion.section>
          );
        })}
      </main>
      )}

      <AnimatePresence>
        {shown && (
          <motion.div
            key={shown.n}
            className="mon-reward-show"
            style={{ ['--kid' as string]: shown.kid.color }}
            onClick={() => setShown(null)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="mon-reward-show-card"
              initial={{ scale: 0.3, rotate: -8 }}
              animate={{ scale: 1, rotate: 0 }}
              exit={{ scale: 0.6, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 16 }}
            >
              <div className="mon-reward-show-who">
                <Avatar kid={shown.kid} size={44} /> {shown.kid.name}
              </div>
              <motion.div className="mon-reward-show-icon" animate={{ y: [0, -12, 0], rotate: [0, -6, 6, 0] }} transition={{ repeat: Infinity, duration: 1.6 }}>
                <TaskIcon icon={shown.emoji} />
              </motion.div>
              <div className="mon-reward-show-title">{shown.title}</div>
              <div className="mon-reward-show-togo">
                Noch <b>{shown.toGo}</b> {shown.toGo === 1 ? 'Punkt' : 'Punkte'}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {chrome && (
          <motion.div className="mon-chrome" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <SyncBadge />
            <span className="sync-badge">{wake ? '☀️ Bildschirm bleibt an' : wake === false ? '💤 Wach-Modus nicht verfügbar' : ''}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {!started && (
        <motion.button className="mon-start" onClick={start} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <span>📺</span>
          Tippen zum Starten
          <small>Vollbild · Sound · Bildschirm bleibt an</small>
        </motion.button>
      )}
    </div>
  );
}
