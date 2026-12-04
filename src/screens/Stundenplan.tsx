import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../data/store';
import { inArtifact } from '../data/env';
import { useCalendar } from '../data/calendar';
import { DayPlan } from '../components/DayPlan';
import { Avatar } from '../components/Avatar';
import { FloatingStars } from '../components/FloatingStars';
import {
  fmtDay,
  fmtEventWhen,
  fmtTime,
  isFreeEvent,
  parseYmd,
  pickDay,
  schoolDayIndex,
  subjectStyle,
  timetableFor,
  upcomingEvents,
  WEEKDAYS_SHORT,
  ymd,
} from '../logic/plan';
import type { Kid, PlanChange, Timetable } from '../types';

function useNow(ms = 30_000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export const CHANGE_LABEL: Record<PlanChange['kind'], string> = {
  ausfall: '❌ fällt aus',
  vertretung: '🔄 Vertretung',
  info: '📌 Hinweis',
  frei: '🎉 schulfrei',
};

/** Ganze Woche als Tabelle; heutiger Tag hervorgehoben */
export function WeekGrid({ tt, now }: { tt: Timetable; now: number }) {
  const today = schoolDayIndex(ymd(new Date(now)));
  const periods = [...tt.periods].sort((a, b) => a.start.localeCompare(b.start));
  // Stunden, die an keinem Tag belegt sind, am Ende weglassen
  const used = (id: string) => tt.days.some((d) => d?.[id]?.subject);
  let last = periods.length - 1;
  while (last > 0 && (periods[last].pause || !used(periods[last].id))) last--;
  const shown = periods.slice(0, last + 1);
  return (
    <div className="week-wrap">
      <table className="week">
        <thead>
          <tr>
            <th />
            {['Mo', 'Di', 'Mi', 'Do', 'Fr'].map((d, i) => (
              <th key={d} className={i === today ? 'today' : ''}>
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((p) =>
            p.pause ? (
              <tr key={p.id} className="week-pause">
                <td>{fmtTime(p.start)}</td>
                <td colSpan={5}>
                  ☕ {p.label} {fmtTime(p.start)}–{fmtTime(p.end)}
                </td>
              </tr>
            ) : (
              <tr key={p.id}>
                <td className="week-time">
                  <b>{p.label.replace('. Stunde', '.')}</b>
                  <small>{fmtTime(p.start)}</small>
                </td>
                {[0, 1, 2, 3, 4].map((d) => {
                  const l = tt.days[d]?.[p.id];
                  const st = subjectStyle(l?.subject ?? '');
                  return (
                    <td key={d} className={(d === today ? 'today ' : '') + (l ? 'has' : 'leer')} style={{ ['--subj' as string]: st.color }}>
                      {l ? (
                        <>
                          <span className="week-emoji">{st.emoji}</span>
                          <b>{l.subject.replace(/\//g, '/\u200b')}</b>
                          {l.teacher && <small>{l.teacher}</small>}
                        </>
                      ) : (
                        '–'
                      )}
                    </td>
                  );
                })}
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Stundenplan() {
  const { data } = useStore();
  const now = useNow();
  const kids = [...data.kids].sort((a, b) => a.order - b.order);
  const [sel, setSel] = useState<string>(() => kids[0]?.id ?? '');
  const kid: Kid | undefined = kids.find((k) => k.id === sel) ?? kids[0];
  const cal = useCalendar(data.kids);
  if (!kid) return null;
  const tt = timetableFor(data, kid);
  const pick = pickDay(tt, now, cal.events, data.changes);
  const today = ymd(new Date(now));
  const upcomingChanges = data.changes
    .filter((c) => c.kidId === kid.id && c.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const events = upcomingEvents(cal.events, [kid.id], now, 60);
  return (
    <div className="screen plan-screen">
      <FloatingStars count={8} />
      <header className="parent-head">
        <Link to="/" className="round-btn">
          🏠
        </Link>
        <h2>📅 Stundenplan</h2>
        {!inArtifact && (
          <a href="/stundenplan" className="round-btn" title="Eigene Seite im Vollbild (z. B. für den Monitor)">
            📺
          </a>
        )}
        <Link to="/eltern" state={{ tab: 'stundenplan' }} className="round-btn" title="Bearbeiten (Eltern)">
          ✏️
        </Link>
      </header>

      <nav className="plan-kids">
        {kids.map((k) => (
          <button key={k.id} className={k.id === kid.id ? 'on' : ''} style={{ ['--kid' as string]: k.color }} onClick={() => setSel(k.id)}>
            <Avatar kid={k} size={34} /> {k.name}
          </button>
        ))}
      </nav>

      <div className="plan-layout">
        <div>
          <DayPlan kid={kid} pick={pick} changes={data.changes} now={now} />
          {(upcomingChanges.length > 0 || events.length > 0) && (
            <section className="card">
              <h3>🗓️ Demnächst</h3>
              <ul className="plan-list">
                {upcomingChanges.map((c) => {
                  const p = tt.periods.find((x) => x.id === c.periodId);
                  return (
                    <li key={c.id}>
                      <small>
                        {WEEKDAYS_SHORT[parseYmd(c.date).getDay()]} {fmtDay(c.date)}
                        {p ? ' · ' + p.label : ''}
                      </small>
                      <span>
                        {CHANGE_LABEL[c.kind]}
                        {c.subject ? ': ' + c.subject : ''}
                        {c.note ? ' – ' + c.note : ''}
                      </span>
                    </li>
                  );
                })}
                {events.map((e) => (
                  <li key={e.id} className={isFreeEvent(e) ? 'free' : ''}>
                    <small>{fmtEventWhen(e, now)}</small>
                    <span>
                      {isFreeEvent(e) ? '🎉 ' : '📅 '}
                      {e.title}
                      {e.location ? ' · ' + e.location.split('\n')[0] : ''}
                    </span>
                  </li>
                ))}
              </ul>
              {cal.updated && <p className="hint">Schulkalender aktualisiert: {new Date(cal.updated).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}</p>}
            </section>
          )}
        </div>
        <section className="card">
          <h3>
            Woche {tt.title ? <small className="hint">· {tt.title}</small> : null}
          </h3>
          <WeekGrid tt={tt} now={now} />
          {tt.legend && <p className="hint">{tt.legend}</p>}
          {tt.validFrom && <p className="hint">Gültig ab {fmtDay(tt.validFrom)}{tt.validFrom.slice(0, 4)}</p>}
        </section>
      </div>
    </div>
  );
}

