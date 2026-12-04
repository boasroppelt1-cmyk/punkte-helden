import { motion } from 'framer-motion';
import type { Kid, PlanChange } from '../types';
import { Avatar } from './Avatar';
import {
  dayNotes,
  fmtDay,
  fmtTime,
  needsSportBag,
  parseYmd,
  rowProgress,
  rowState,
  schoolEnd,
  schoolStart,
  subjectStyle,
  WEEKDAYS,
  WEEKDAYS_SHORT,
  type DayPick,
} from '../logic/plan';

const freeEmoji = (reason = '') =>
  /weihnacht|heilig|silvester|neujahr/i.test(reason) ? '🎄' : /oster/i.test(reason) ? '🐣' : /sommer/i.test(reason) ? '🏖️' : /herbst/i.test(reason) ? '🍂' : /pfingst/i.test(reason) ? '🌼' : '🎉';

/** Ein Schultag eines Kindes: Stunden mit Zeiten, aktuelle Stunde hervorgehoben */
export function DayPlan({ kid, pick, changes, now, big }: { kid: Kid; pick: DayPick; changes: PlanChange[]; now: number; big?: boolean }) {
  const start = schoolStart(pick.rows);
  const end = schoolEnd(pick.rows);
  const notes = dayNotes(changes, kid.id, pick.date);
  const sport = needsSportBag(pick.rows);
  const wd = WEEKDAYS[parseYmd(pick.date).getDay()];
  const free = [pick.todayOff, pick.skipped].find((f) => f?.off && f.reason);
  return (
    <section className={'dayplan' + (big ? ' big' : '')} style={{ ['--kid' as string]: kid.color }}>
      <header className="dp-head">
        <Avatar kid={kid} size={big ? 64 : 44} />
        <div className="dp-who">
          <h2>{kid.name}</h2>
          <div className="dp-when">
            <b>{pick.label}</b>
            {!pick.label.startsWith(wd) && <span> · {wd}</span>}
            {pick.label === wd && <span> · {fmtDay(pick.date)}</span>}
          </div>
        </div>
        {start && end && (
          <div className="dp-times">
            <span>🏫 {fmtTime(start)}</span>
            <span>🏠 {fmtTime(end)}</span>
          </div>
        )}
      </header>

      {free && (
        <div className="dp-free">
          <span>{freeEmoji(free.reason)}</span>
          <div>
            <b>{pick.todayOff ? 'Heute frei: ' : 'Vorher frei: '}{free.reason}</b>
            {pick.todayOff && free.until && <small>bis {WEEKDAYS_SHORT[parseYmd(free.until).getDay()]} {fmtDay(free.until)}</small>}
          </div>
        </div>
      )}

      {(notes.length > 0 || sport) && (
        <div className="dp-notes">
          {sport && <span className="dp-note">👟 Sportsachen einpacken</span>}
          {notes.map((n) => (
            <span key={n.id} className="dp-note">
              📌 {n.note || n.subject}
            </span>
          ))}
        </div>
      )}

      <ol className="dp-rows">
        {pick.rows.map((r) => {
          const state = rowState(r, pick.date, now);
          if (r.period.pause)
            return (
              <li key={r.period.id} className={'dp-pause ' + state}>
                <span className="dp-time">{fmtTime(r.period.start)}</span>
                <span>☕ {r.period.label}</span>
                {state === 'jetzt' && <span className="dp-now-tag">jetzt</span>}
              </li>
            );
          const subject = r.lesson?.subject;
          const st = subjectStyle(subject ?? '');
          return (
            <motion.li
              key={r.period.id}
              layout
              className={['dp-row', state, !subject ? 'leer' : '', r.cancelled ? 'cancel' : '', r.replaced ? 'replaced' : ''].join(' ')}
              style={{ ['--subj' as string]: st.color }}
            >
              <span className="dp-time">
                {fmtTime(r.period.start)}
                <small>{r.period.label.replace('. Stunde', '.')}</small>
              </span>
              <span className="dp-emoji">{subject ? st.emoji : '·'}</span>
              <span className="dp-subj">
                <b>{subject ?? 'frei'}</b>
                {r.lesson?.teacher && <small>{r.lesson.teacher}</small>}
                {r.change?.note && <small className="dp-change-note">📌 {r.change.note}</small>}
              </span>
              {r.cancelled && <span className="dp-tag no">fällt aus</span>}
              {r.replaced && <span className="dp-tag">Vertretung</span>}
              {state === 'jetzt' && !r.cancelled && (
                <span className="dp-tag now">
                  jetzt
                  <i style={{ width: Math.round(rowProgress(r, now) * 100) + '%' }} />
                </span>
              )}
            </motion.li>
          );
        })}
        {pick.rows.length === 0 && <li className="empty">Kein Unterricht eingetragen</li>}
      </ol>
    </section>
  );
}
