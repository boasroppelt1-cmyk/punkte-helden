import { useEffect, useState } from 'react';
import { uid, useStore } from '../data/store';
import { fetchCalendar } from '../data/calendar';
import { inArtifact } from '../data/env';
import { CHANGE_LABEL, WeekGrid } from './Stundenplan';
import { Avatar } from '../components/Avatar';
import { showMessage } from '../ui/dialog';
import { fmtDay, parseYmd, subjectStyle, timetableFor, WEEKDAYS_SHORT, ymd } from '../logic/plan';
import type { ChangeKind, Kid, Lesson, Period, PlanChange, Timetable } from '../types';

const DAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag'];
const SUBJECTS = ['Freiarbeit', 'Freiarbeit · Lesen', 'Deutsch', 'Mathe', 'Sachunterricht', 'Englisch', 'Religion', 'Musik', 'Jekits', 'Sport', 'Schwimmen', 'Kunst', 'Sach/Kunst', 'Förderunterricht', 'AG'];

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

/** Eltern-Bereich → 📅 Stundenplan */
export function PlanEditor() {
  const { data } = useStore();
  const kids = [...data.kids].sort((a, b) => a.order - b.order);
  const [sel, setSel] = useState(kids[0]?.id ?? '');
  const kid = kids.find((k) => k.id === sel) ?? kids[0];
  if (!kid) return <section className="card">Bitte zuerst ein Kind anlegen.</section>;
  return (
    <>
      <nav className="plan-kids">
        {kids.map((k) => (
          <button key={k.id} className={k.id === kid.id ? 'on' : ''} style={{ ['--kid' as string]: k.color }} onClick={() => setSel(k.id)}>
            <Avatar kid={k} size={30} /> {k.name}
          </button>
        ))}
      </nav>
      <TimetableEditor key={kid.id} kid={kid} />
      <ChangesEditor kid={kid} />
      {!inArtifact && <CalendarSources />}
    </>
  );
}

function TimetableEditor({ kid }: { kid: Kid }) {
  const { data, saveTimetable } = useStore();
  const saved = timetableFor(data, kid);
  const [tt, setTt] = useState<Timetable>(() => clone(saved));
  const [day, setDay] = useState(() => {
    const w = new Date().getDay();
    return w >= 1 && w <= 5 ? w - 1 : 0;
  });
  const [times, setTimes] = useState(false);
  const dirty = JSON.stringify(tt) !== JSON.stringify(saved);
  const stored = data.timetables.some((t) => t.kidId === kid.id);

  const periods = [...tt.periods].sort((a, b) => a.start.localeCompare(b.start));
  const setLesson = (pid: string, patch: Partial<Lesson>) => {
    const days = tt.days.map((d) => ({ ...d }));
    while (days.length < 5) days.push({});
    const cur = days[day][pid] ?? { subject: '' };
    const next = { ...cur, ...patch };
    if (!next.teacher) delete next.teacher;
    if (!next.subject && !next.teacher) delete days[day][pid];
    else days[day][pid] = next;
    setTt({ ...tt, days });
  };
  const setPeriod = (id: string, patch: Partial<Period>) => setTt({ ...tt, periods: tt.periods.map((p) => (p.id === id ? { ...p, ...patch } : p)) });

  return (
    <section className="card" style={{ ['--kid' as string]: kid.color }}>
      <div className="row-between">
        <h3>📅 Stundenplan {kid.name}</h3>
        <span className="hint">{stored ? 'gespeichert' : 'noch kein Plan gespeichert'}</span>
      </div>

      <div className="te-row wrap">
        <label>
          Klasse
          <input className="input" value={tt.title ?? ''} placeholder="z. B. Klasse M9 · 1. Klasse" onChange={(e) => setTt({ ...tt, title: e.target.value })} />
        </label>
        <label>
          Gültig ab
          <input className="input" type="date" value={tt.validFrom ?? ''} onChange={(e) => setTt({ ...tt, validFrom: e.target.value })} />
        </label>
      </div>

      <nav className="plan-days">
        {DAYS.map((d, i) => (
          <button key={d} className={i === day ? 'on' : ''} onClick={() => setDay(i)}>
            {d.slice(0, 2)}
          </button>
        ))}
        <button className={times ? 'on' : ''} onClick={() => setTimes((x) => !x)}>
          ⏰ Zeiten
        </button>
      </nav>

      {times ? (
        <div className="plan-edit">
          {periods.map((p) => (
            <div key={p.id} className="plan-edit-row">
              <input className="input" value={p.label} onChange={(e) => setPeriod(p.id, { label: e.target.value })} />
              <input className="input time" type="time" value={p.start} onChange={(e) => setPeriod(p.id, { start: e.target.value })} />
              <input className="input time" type="time" value={p.end} onChange={(e) => setPeriod(p.id, { end: e.target.value })} />
              <label className="check">
                <input type="checkbox" checked={!!p.pause} onChange={(e) => setPeriod(p.id, { pause: e.target.checked || undefined })} /> Pause
              </label>
              <button className="btn tiny no" onClick={() => setTt({ ...tt, periods: tt.periods.filter((x) => x.id !== p.id) })}>
                🗑️
              </button>
            </div>
          ))}
          <div className="te-row wrap">
            <button
              className="btn"
              onClick={() => {
                const lastEnd = periods[periods.length - 1]?.end ?? '07:45';
                const n = periods.filter((p) => !p.pause).length + 1;
                setTt({ ...tt, periods: [...tt.periods, { id: 's' + uid(), label: `${n}. Stunde`, start: lastEnd, end: lastEnd }] });
              }}
            >
              ＋ Stunde
            </button>
            <button
              className="btn"
              onClick={() => {
                const lastEnd = periods[periods.length - 1]?.end ?? '10:00';
                setTt({ ...tt, periods: [...tt.periods, { id: 'p' + uid(), label: 'Pause', start: lastEnd, end: lastEnd, pause: true }] });
              }}
            >
              ＋ Pause
            </button>
          </div>
        </div>
      ) : (
        <div className="plan-edit">
          {periods
            .filter((p) => !p.pause)
            .map((p) => {
              const l = tt.days[day]?.[p.id];
              return (
                <div key={p.id} className="plan-edit-row lesson" style={{ ['--subj' as string]: subjectStyle(l?.subject ?? '').color }}>
                  <span className="plan-edit-time">
                    <b>{p.label.replace('. Stunde', '.')}</b>
                    <small>{p.start}</small>
                  </span>
                  <span className="plan-edit-emoji">{l?.subject ? subjectStyle(l.subject).emoji : '·'}</span>
                  <input className="input" list="faecher" placeholder="frei" value={l?.subject ?? ''} onChange={(e) => setLesson(p.id, { subject: e.target.value })} />
                  <input className="input" placeholder="Lehrer/in" value={l?.teacher ?? ''} onChange={(e) => setLesson(p.id, { teacher: e.target.value })} />
                </div>
              );
            })}
          <datalist id="faecher">
            {SUBJECTS.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </div>
      )}

      <label>
        Hinweis / Legende
        <input className="input" value={tt.legend ?? ''} onChange={(e) => setTt({ ...tt, legend: e.target.value })} />
      </label>

      <div className="te-row wrap">
        <button
          className="btn primary"
          disabled={!dirty && stored}
          onClick={() => {
            const clean: Timetable = {
              ...tt,
              id: kid.id,
              kidId: kid.id,
              title: tt.title?.trim() || undefined,
              legend: tt.legend?.trim() || undefined,
              days: tt.days.map((d) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, { ...v, subject: v.subject.trim() }]).filter(([, v]) => (v as Lesson).subject))),
            };
            saveTimetable(clean);
          }}
        >
          💾 Speichern
        </button>
        {dirty && (
          <button className="btn" onClick={() => setTt(clone(saved))}>
            ↩️ Verwerfen
          </button>
        )}
      </div>

      <details className="plan-preview">
        <summary>Vorschau ganze Woche</summary>
        <WeekGrid tt={tt} now={Date.now()} />
      </details>
    </section>
  );
}

function ChangesEditor({ kid }: { kid: Kid }) {
  const { data, saveChange, deleteChange } = useStore();
  const tt = timetableFor(data, kid);
  const lessons = [...tt.periods].filter((p) => !p.pause).sort((a, b) => a.start.localeCompare(b.start));
  const today = ymd(new Date());
  const [date, setDate] = useState(today);
  const [periodId, setPeriodId] = useState('');
  const [kind, setKind] = useState<ChangeKind>('ausfall');
  const [subject, setSubject] = useState('');
  const [note, setNote] = useState('');
  const list = data.changes.filter((c) => c.kidId === kid.id && c.date >= today).sort((a, b) => (a.date + (a.periodId ?? '')).localeCompare(b.date + (b.periodId ?? '')));
  const old = data.changes.filter((c) => c.kidId === kid.id && c.date < today);

  const kinds: [ChangeKind, string][] = periodId
    ? [
        ['ausfall', '❌ Fällt aus'],
        ['vertretung', '🔄 Vertretung / anderes Fach'],
        ['info', '📌 Hinweis'],
      ]
    : [
        ['frei', '🎉 Ganzer Tag frei'],
        ['info', '📌 Hinweis für den Tag'],
      ];
  useEffect(() => {
    if (!kinds.some(([k]) => k === kind)) setKind(kinds[0][0]);
  }, [periodId]); // eslint-disable-line react-hooks/exhaustive-deps

  const canAdd = !!date && (kind === 'vertretung' ? !!subject.trim() : kind === 'info' ? !!note.trim() : true);

  return (
    <section className="card">
      <h3>✏️ Änderungen & Ausfälle</h3>
      <p className="hint">Gelten nur für einen Tag, der normale Plan bleibt. Auch für Ausflüge oder „Turnbeutel mitbringen“.</p>
      <div className="te-row wrap">
        <label>
          Tag
          <input className="input" type="date" value={date} min={today} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          Stunde
          <select className="input" value={periodId} onChange={(e) => setPeriodId(e.target.value)}>
            <option value="">Ganzer Tag</option>
            {lessons.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} ({p.start})
              </option>
            ))}
          </select>
        </label>
        <label>
          Was?
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value as ChangeKind)}>
            {kinds.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="te-row wrap">
        {kind === 'vertretung' && <input className="input" list="faecher" placeholder="Fach (z. B. Sport)" value={subject} onChange={(e) => setSubject(e.target.value)} />}
        <input className="input" placeholder={kind === 'frei' ? 'Grund (z. B. Ausflug, Studientag)' : 'Notiz (optional)'} value={note} onChange={(e) => setNote(e.target.value)} />
        <button
          className="btn primary"
          disabled={!canAdd}
          onClick={() => {
            if (schoolDayIndexSafe(date) < 0) return showMessage('Das ist ein Wochenende.');
            const c: PlanChange = {
              id: uid(),
              kidId: kid.id,
              date,
              kind,
              ...(periodId ? { periodId } : {}),
              ...(kind === 'vertretung' && subject.trim() ? { subject: subject.trim() } : {}),
              ...(note.trim() ? { note: note.trim() } : {}),
              createdAt: Date.now(),
            };
            saveChange(c);
            setSubject('');
            setNote('');
          }}
        >
          ＋ Eintragen
        </button>
      </div>
      <ul className="plan-list">
        {list.map((c) => {
          const p = tt.periods.find((x) => x.id === c.periodId);
          return (
            <li key={c.id}>
              <small>
                {WEEKDAYS_SHORT[parseYmd(c.date).getDay()]} {fmtDay(c.date)} · {p ? p.label : 'ganzer Tag'}
              </small>
              <span>
                {CHANGE_LABEL[c.kind]}
                {c.subject ? ': ' + c.subject : ''}
                {c.note ? ' – ' + c.note : ''}
              </span>
              <button className="btn tiny no" onClick={() => deleteChange(c.id)}>
                🗑️
              </button>
            </li>
          );
        })}
        {list.length === 0 && <li className="empty">Keine Änderungen eingetragen</li>}
      </ul>
      {old.length > 0 && (
        <button className="btn tiny" onClick={() => old.forEach((c) => deleteChange(c.id))}>
          🧹 {old.length} vergangene löschen
        </button>
      )}
    </section>
  );
}

const schoolDayIndexSafe = (d: string) => {
  const w = parseYmd(d).getDay();
  return w >= 1 && w <= 5 ? w - 1 : -1;
};

type Source = { kidId: string; url: string };
const sessionHeader = (): Record<string, string> => {
  try {
    const t = localStorage.getItem('punkte-helden:session');
    return t ? { 'x-session': t } : {};
  } catch {
    return {};
  }
};

/** Kalender-Links aus der Elternnachricht-App (bleiben auf dem Server) */
function CalendarSources() {
  const { data } = useStore();
  const [sources, setSources] = useState<Source[] | null>(null);
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  useEffect(() => {
    fetch('/api/kalender/quellen', { cache: 'no-store', headers: sessionHeader() })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))))
      .then((j) => setSources(j.sources ?? []))
      .catch(() => setErr('Nur in der Online-Version (Cloudflare) verfügbar.'));
  }, []);
  const urlOf = (k: Kid) => sources?.find((s) => s.kidId === k.id || k.name.toLowerCase().startsWith(s.kidId.toLowerCase()))?.url ?? '';
  const setUrl = (k: Kid, url: string) => {
    const rest = (sources ?? []).filter((s) => !(s.kidId === k.id || k.name.toLowerCase().startsWith(s.kidId.toLowerCase())));
    setSources([...rest, { kidId: k.id, url }]);
  };
  const save = async () => {
    setErr('');
    const r = await fetch('/api/kalender/quellen', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...sessionHeader() },
      body: JSON.stringify({ sources: (sources ?? []).filter((s) => s.url.trim()) }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setErr(j.error || 'Speichern fehlgeschlagen');
    setSources(j.sources);
    refresh();
  };
  const refresh = async () => {
    setInfo('Wird geladen…');
    const c = await fetchCalendar(true);
    if (!c) return setInfo('Kalender konnte nicht geladen werden.');
    setInfo(`${c.events.length} Termine geladen${c.errors?.length ? ' · Fehler: ' + c.errors.join(', ') : ''}`);
  };
  return (
    <section className="card">
      <h3>🏫 Schulkalender (Elternnachricht)</h3>
      <p className="hint">
        Ferien, Feiertage und Termine kommen aus den Kalender-Links der Elternnachricht-App (Termine → Kalender einbinden). An freien Tagen zeigt der
        Monitor automatisch den nächsten Schultag. Die Links bleiben auf dem Server und erscheinen nicht auf dem Monitor.
      </p>
      {sources &&
        [...data.kids]
          .sort((a, b) => a.order - b.order)
          .map((k) => (
            <label key={k.id}>
              {k.name}
              <input className="input mono" placeholder="https://www.elternnachricht.de/eltern-kalender/…" value={urlOf(k)} onChange={(e) => setUrl(k, e.target.value)} />
            </label>
          ))}
      {err && <p className="error">{err}</p>}
      {sources && (
        <div className="te-row wrap">
          <button className="btn primary" onClick={save}>
            💾 Links speichern
          </button>
          <button className="btn" onClick={refresh}>
            🔄 Jetzt aktualisieren
          </button>
          {info && <span className="hint">{info}</span>}
        </div>
      )}
    </section>
  );
}
