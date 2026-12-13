import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { NumberField } from '../components/NumberField';
import { Link, useLocation } from 'react-router-dom';
import { PlanEditor } from './PlanEditor';
import { sha256, uid, useStore } from '../data/store';
import { loadFirebaseSetup, parseFirebaseConfig } from '../data/repo';
import { exportCSV, exportJSON, readBackup } from '../data/backup';
import { createDefaultData, AVATARS, KID_COLORS, TASK_EMOJIS } from '../data/defaults';
import { CATEGORY_INFO, fmtDate, openRewardCount, rewardsOf } from '../logic/points';
import { DEFAULT_REWARD } from '../data/defaults';
import { PinPad } from '../components/PinPad';
import { Avatar } from '../components/Avatar';
import { SyncBadge } from '../components/SyncBadge';
import { useCelebrations } from '../components/Celebrations';
import type { Category, Entry, Kid, Task } from '../types';
import { askConfirm, showMessage } from '../ui/dialog';
import { inArtifact } from '../data/env';
import { CUSTOM_ICONS, TaskIcon, iconText } from '../components/TaskIcon';
import { IconPicker } from '../components/IconPicker';

type Tab = 'bestaetigen' | 'belohnungen' | 'bonus' | 'aufgaben' | 'stundenplan' | 'kinder' | 'verlauf' | 'einstellungen';

export function Parent() {
  const { data } = useStore();
  const { setQuiet } = useCelebrations();
  // PIN gilt nur, solange der Eltern-Bereich offen ist – nach dem Verlassen neu eingeben
  const [ok, setOk] = useState(false);
  const loc = useLocation();
  const [tab, setTab] = useState<Tab>(() => ((loc.state as { tab?: Tab } | null)?.tab ?? 'bestaetigen'));
  useEffect(() => {
    setQuiet(true);
    return () => setQuiet(false);
  }, [setQuiet]);

  const unlock = () => {
    setOk(true);
  };
  const lock = () => {
    setOk(false);
  };

  if (!ok)
    return (
      <div className="screen parent-lock">
        <Link to="/" className="round-btn corner">
          🏠
        </Link>
        <PinPad hash={data.settings.pinHash} onOk={unlock} />
      </div>
    );

  const pending = data.entries.filter((e) => e.status === 'pending').length;
  const openRewards = openRewardCount(data);
  const tabs: [Tab, string, string][] = [
    ['bestaetigen', '✅', 'Bestätigen'],
    ['belohnungen', '🎁', 'Belohnungen'],
    ['bonus', '⭐', 'Bonus'],
    ['aufgaben', '📋', 'Aufgaben'],
    ['stundenplan', '📅', 'Stundenplan'],
    ['kinder', '🧒', 'Kinder'],
    ['verlauf', '📜', 'Verlauf'],
    ['einstellungen', '⚙️', 'Einstellungen'],
  ];

  return (
    <div className="screen parent">
      <header className="parent-head">
        <Link to="/" className="round-btn">
          🏠
        </Link>
        <h2>Eltern-Bereich</h2>
        <SyncBadge />
        <button className="round-btn" onClick={lock} title="Sperren">
          🔒
        </button>
      </header>
      <nav className="parent-tabs">
        {tabs.map(([t, i, l]) => (
          <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {i} {l}
            {t === 'bestaetigen' && pending > 0 && <span className="pill-count">{pending}</span>}
            {t === 'belohnungen' && openRewards > 0 && <span className="pill-count">{openRewards}</span>}
          </button>
        ))}
      </nav>
      <main className="parent-body">
        {tab === 'bestaetigen' && <Approve />}
        {tab === 'belohnungen' && <Rewards />}
        {tab === 'bonus' && <Bonus />}
        {tab === 'aufgaben' && <Tasks />}
        {tab === 'stundenplan' && <PlanEditor />}
        {tab === 'kinder' && <Kids />}
        {tab === 'verlauf' && <History />}
        {tab === 'einstellungen' && <SettingsTab />}
      </main>
    </div>
  );
}

const kidOf = (kids: Kid[], id: string) => kids.find((k) => k.id === id);

function EntryRow({ e, children }: { e: Entry; children?: React.ReactNode }) {
  const { data } = useStore();
  const k = kidOf(data.kids, e.kidId);
  return (
    <motion.li layout initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 60 }} className={'entry-row h-' + e.status}>
      <span className="entry-kid" style={{ background: k?.color }}>
        {k && <TaskIcon icon={k.avatar} />}
      </span>
      <span className="h-emoji"><TaskIcon icon={e.emoji} /></span>
      <span className="h-title">
        {e.title}
        <small>
          {k?.name} · {fmtDate(e.createdAt)}
          {e.status === 'undone' && ' · rückgängig'}
          {e.status === 'rejected' && ' · abgelehnt'}
          {e.status === 'pending' && ' · wartet'}
        </small>
      </span>
      <span className="h-pts">{e.points > 0 ? '+' : ''}{e.points}</span>
      <span className="entry-actions">{children}</span>
    </motion.li>
  );
}

function Approve() {
  const { data, setStatus, saveSettings } = useStore();
  const list = data.entries.filter((e) => e.status === 'pending').sort((a, b) => a.createdAt - b.createdAt);
  return (
    <section className="card">
      <div className="row-between">
        <h3>Wartende Einträge</h3>
        {list.length > 1 && (
          <button className="btn primary" onClick={() => list.forEach((e) => setStatus(e, 'approved'))}>
            ✅ Alle bestätigen
          </button>
        )}
      </div>
      <ul className="entry-list">
        <AnimatePresence>
          {list.map((e) => (
            <EntryRow key={e.id} e={e}>
              <button className="btn ok" onClick={() => setStatus(e, 'approved')}>
                ✓
              </button>
              <button className="btn no" onClick={() => setStatus(e, 'rejected')}>
                ✕
              </button>
            </EntryRow>
          ))}
        </AnimatePresence>
        {list.length === 0 && <li className="empty">Alles erledigt – nichts wartet. 🎉</li>}
      </ul>
      <label className="toggle">
        <input type="checkbox" checked={data.settings.requireApproval} onChange={(e) => saveSettings({ requireApproval: e.target.checked })} />
        <span />
        Einträge der Kinder müssen bestätigt werden
      </label>
    </section>
  );
}

const REWARD_ICONS = ['icon:booster', '🃏', '⚽', '🍦', '🍫', '🍕', '🎮', '📺', '🎟️', '🧸', '🧩', '📚', '🚲', '🎁', '💶', '🏊'];

function RewardEditor({ kid }: { kid: Kid }) {
  const { saveKid } = useStore();
  const cur = kid.reward ?? DEFAULT_REWARD;
  const [title, setTitle] = useState(cur.title);
  const [emoji, setEmoji] = useState(cur.emoji);
  const [pick, setPick] = useState(false);
  const dirty = title.trim() !== cur.title || emoji !== cur.emoji;
  return (
    <div className="reward-editor">
      <div className="te-row">
        <button className="emoji-btn" onClick={() => setPick((x) => !x)} aria-label="Bild wählen">
          <TaskIcon icon={emoji} />
        </button>
        <input className="input" value={title} maxLength={40} placeholder="Belohnung, z. B. Match Attax Booster" onChange={(e) => setTitle(e.target.value)} />
        <button className="btn primary" disabled={!dirty || !title.trim()} onClick={() => saveKid({ ...kid, reward: { title: title.trim(), emoji } })}>
          💾
        </button>
      </div>
      {pick && (
        <IconPicker
          value={emoji}
          options={REWARD_ICONS}
          onPick={(e) => {
            setEmoji(e);
            setPick(false);
          }}
        />
      )}
    </div>
  );
}

function Rewards() {
  const { data, giveReward, ungiveReward } = useStore();
  const kids = [...data.kids].sort((a, b) => a.order - b.order);
  return (
    <>
      <p className="hint">
        Für jeden Meilenstein ({data.settings.milestoneSize} Punkte) gibt es eine echte Belohnung. Hier seht ihr, was noch übergeben werden muss. Eine geänderte Belohnung gilt ab dem nächsten Meilenstein.
      </p>
      {kids.map((k) => {
        const r = rewardsOf(data, k);
        const reward = k.reward ?? DEFAULT_REWARD;
        return (
          <section key={k.id} className="card" style={{ ['--kid' as string]: k.color }}>
            <div className="te-row">
              <Avatar kid={k} size={48} ring={false} />
              <h3 style={{ margin: 0, flex: 1 }}>{k.name}</h3>
              <span className="hint">{r.reached} Meilensteine</span>
            </div>
            <RewardEditor key={k.id + reward.title + reward.emoji} kid={k} />
            <ul className="entry-list">
              <AnimatePresence initial={false}>
                {r.owed.map((o) => (
                  <motion.li key={o.level} layout initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 60 }} className="entry-row reward-row owed">
                    <span className="h-emoji">
                      <TaskIcon icon={reward.emoji} />
                    </span>
                    <span className="h-title">
                      {reward.title}
                      <small>
                        Meilenstein {o.level} ({o.m.label}) · erreicht {new Date(o.at).toLocaleDateString('de-DE')}
                      </small>
                    </span>
                    <span className="entry-actions">
                      <button className="btn ok" onClick={() => giveReward(k, o.level)}>
                        ✅ Übergeben
                      </button>
                    </span>
                  </motion.li>
                ))}
              </AnimatePresence>
              {r.owed.length === 0 && <li className="empty">Keine offene Belohnung. 👍</li>}
            </ul>
            {r.given.length > 0 && (
              <details className="reward-history">
                <summary>Schon übergeben ({r.given.length})</summary>
                <ul className="entry-list">
                  {r.given.map((g) => (
                    <li key={g.id} className="entry-row">
                      <span className="h-emoji">
                        <TaskIcon icon={g.emoji} />
                      </span>
                      <span className="h-title">
                        {g.title}
                        <small>
                          Meilenstein {g.level} · übergeben {new Date(g.givenAt).toLocaleDateString('de-DE')}
                        </small>
                      </span>
                      <span className="entry-actions">
                        <button className="btn tiny" onClick={() => ungiveReward(g.id)}>
                          ↩️ Rückgängig
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        );
      })}
    </>
  );
}

function Bonus() {
  const { data, addBonus } = useStore();
  const kids = [...data.kids].sort((a, b) => a.order - b.order);
  const [kidId, setKid] = useState(kids[0]?.id);
  const [pts, setPts] = useState(2);
  const [note, setNote] = useState('');
  const [done, setDone] = useState(false);
  const give = () => {
    if (!kidId || !pts) return;
    addBonus(kidId, pts, note.trim());
    setNote('');
    setDone(true);
    setTimeout(() => setDone(false), 1800);
  };
  return (
    <section className="card">
      <h3>🎁 Bonuspunkte vergeben</h3>
      <div className="kid-choice">
        {kids.map((k) => (
          <button key={k.id} className={kidId === k.id ? 'on' : ''} style={{ ['--kid' as string]: k.color }} onClick={() => setKid(k.id)}>
            <Avatar kid={k} size={48} ring={false} /> {k.name}
          </button>
        ))}
      </div>
      <div className="stepper">
        <button onClick={() => setPts((p) => p - 1)}>−</button>
        <motion.b key={pts} initial={{ scale: 1.4 }} animate={{ scale: 1 }}>
          {pts > 0 ? '+' : ''}
          {pts}
        </motion.b>
        <button onClick={() => setPts((p) => p + 1)}>+</button>
      </div>
      <div className="quick">
        {[1, 2, 3, 5, 10].map((n) => (
          <button key={n} onClick={() => setPts(n)} className={pts === n ? 'on' : ''}>
            {n}
          </button>
        ))}
      </div>
      <input className="input" placeholder="Wofür? (z. B. Zimmer aufgeräumt, toll geholfen)" value={note} onChange={(e) => setNote(e.target.value)} />
      <button className="btn primary big" onClick={give} disabled={!pts}>
        {done ? '✨ Vergeben!' : pts < 0 ? `${pts} Punkte abziehen` : `+${pts} Punkte vergeben`}
      </button>
      <p className="hint">Negative Werte sind für Korrekturen gedacht.</p>
    </section>
  );
}

function TaskEditor({ task, onDone }: { task: Task; onDone(): void }) {
  const { data, saveTask } = useStore();
  const [t, setT] = useState<Task>(task);
  const [pick, setPick] = useState(false);
  return (
    <div className="task-editor">
      <div className="te-row">
        <button className="emoji-btn" onClick={() => setPick((p) => !p)}>
          <TaskIcon icon={t.emoji} />
        </button>
        <input className="input" value={t.title} maxLength={28} placeholder="Kurzer Name" onChange={(e) => setT({ ...t, title: e.target.value })} />
      </div>
      {pick && (
        <IconPicker
          value={t.emoji}
          options={[...Object.keys(CUSTOM_ICONS), ...TASK_EMOJIS]}
          onPick={(e) => {
            setT({ ...t, emoji: e });
            setPick(false);
          }}
        />
      )}
      <div className="te-row">
        <label>
          Punkte
          <NumberField min={1} max={100} value={t.points} onChange={(points) => setT({ ...t, points })} />
        </label>
        <label>
          Kategorie
          <select className="input" value={t.category} onChange={(e) => setT({ ...t, category: e.target.value as Category })}>
            <option value="lernen">📚 Lernen</option>
            <option value="haushalt">🏠 Haushalt</option>
            <option value="allgemein">🌟 Allgemeines</option>
          </select>
        </label>
        <label>
          Note (für Abzeichen)
          <select className="input" value={t.grade ?? ''} onChange={(e) => setT({ ...t, grade: e.target.value ? Number(e.target.value) : undefined })}>
            <option value="">–</option>
            {[1, 2, 3, 4].map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="te-row wrap">
        <span>Sichtbar für:</span>
        {data.kids.map((k) => {
          const all = !t.kidIds?.length;
          const on = all || t.kidIds!.includes(k.id);
          return (
            <label key={k.id} className="check">
              <input
                type="checkbox"
                checked={on}
                onChange={() => {
                  const cur = all ? data.kids.map((x) => x.id) : t.kidIds!;
                  const next = on ? cur.filter((x) => x !== k.id) : [...cur, k.id];
                  setT({ ...t, kidIds: next.length === data.kids.length ? [] : next });
                }}
              />
              <TaskIcon icon={k.avatar} /> {k.name}
            </label>
          );
        })}
      </div>
      <div className="te-row">
        <button
          className="btn primary"
          disabled={!t.title.trim()}
          onClick={() => {
            saveTask({ ...t, title: t.title.trim() });
            onDone();
          }}
        >
          💾 Speichern
        </button>
        <button className="btn" onClick={onDone}>
          Abbrechen
        </button>
      </div>
    </div>
  );
}

function Tasks() {
  const { data, saveTask, deleteTask } = useStore();
  const [edit, setEdit] = useState<string | null>(null);
  const [draft, setDraft] = useState<Task | null>(null);
  const tasks = [...data.tasks].sort((a, b) => a.order - b.order);
  const move = (i: number, dir: -1 | 1) => {
    const a = tasks[i];
    const b = tasks[i + dir];
    if (!a || !b) return;
    saveTask({ ...a, order: b.order });
    saveTask({ ...b, order: a.order });
  };
  return (
    <section className="card">
      <div className="row-between">
        <h3>📋 Punkte-Katalog</h3>
        <button
          className="btn primary"
          onClick={() => setDraft({ id: uid(), title: '', emoji: '⭐', points: 2, category: 'haushalt', order: (tasks[tasks.length - 1]?.order ?? 0) + 1 })}
        >
          ＋ Neue Aufgabe
        </button>
      </div>
      {draft && <TaskEditor task={draft} onDone={() => setDraft(null)} />}
      <ul className="task-list">
        {tasks.map((t, i) =>
          edit === t.id ? (
            <li key={t.id}>
              <TaskEditor task={t} onDone={() => setEdit(null)} />
            </li>
          ) : (
            <li key={t.id} className="task-row">
              <span className="h-emoji"><TaskIcon icon={t.emoji} /></span>
              <span className="h-title">
                {t.title}
                <small>
                  {CATEGORY_INFO[t.category].emoji} {CATEGORY_INFO[t.category].label}
                  {t.kidIds?.length ? ' · nur ' + t.kidIds.map((id) => kidOf(data.kids, id)?.name).join(', ') : ''}
                </small>
              </span>
              <span className="h-pts">+{t.points}</span>
              <span className="entry-actions">
                <button className="btn tiny" onClick={() => move(i, -1)} disabled={i === 0}>
                  ▲
                </button>
                <button className="btn tiny" onClick={() => move(i, 1)} disabled={i === tasks.length - 1}>
                  ▼
                </button>
                <button className="btn tiny" onClick={() => setEdit(t.id)}>
                  ✏️
                </button>
                <button className="btn tiny no" onClick={async () => (await askConfirm(`„${t.title}“ löschen? Bisherige Punkte bleiben erhalten.`, 'Löschen', true)) && deleteTask(t.id)}>
                  🗑️
                </button>
              </span>
            </li>
          ),
        )}
      </ul>
    </section>
  );
}

function Kids() {
  const { data, saveKid, addKid, deleteKid } = useStore();
  const remove = async (k: Kid) => {
    const n = data.entries.filter((e) => e.kidId === k.id && e.status === 'approved').length;
    const msg = n
      ? `${k.name} entfernen? ${k.name} verschwindet aus der App. Die ${n} Einträge bleiben im Backup erhalten, werden aber nicht mehr angezeigt.`
      : `${k.name} entfernen?`;
    if (await askConfirm(msg, 'Entfernen', true)) deleteKid(k.id);
  };
  return (
    <>
      {[...data.kids]
        .sort((a, b) => a.order - b.order)
        .map((k) => (
          <section key={k.id} className="card kid-edit" style={{ ['--kid' as string]: k.color }}>
            <div className="te-row">
              <Avatar kid={k} size={64} />
              <input className="input" value={k.name} maxLength={16} onChange={(e) => saveKid({ ...k, name: e.target.value })} />
            </div>
            <div className="color-pick">
              {KID_COLORS.map((c) => (
                <button key={c} className={k.color === c ? 'on' : ''} style={{ background: c }} onClick={() => saveKid({ ...k, color: c })} aria-label={c} />
              ))}
              <label className="color-custom" title="Eigene Farbe">
                <input type="color" value={k.color} onChange={(e) => saveKid({ ...k, color: e.target.value })} />
              </label>
            </div>
            <IconPicker value={k.avatar} options={AVATARS} onPick={(a) => saveKid({ ...k, avatar: a })} />
            {data.kids.length > 1 && (
              <button className="btn no tiny kid-remove" onClick={() => remove(k)}>
                🗑️ {k.name} entfernen
              </button>
            )}
          </section>
        ))}
      <button className="btn primary big" onClick={addKid} disabled={data.kids.length >= 6}>
        ＋ Kind hinzufügen
      </button>
      <p className="hint">Neue Kinder bekommen eine eigene Farbe, einen Avatar und den Booster als Belohnung. Alles lässt sich hier ändern, die Belohnung im Tab 🎁 Belohnungen.</p>
    </>
  );
}

function History() {
  const { data, setStatus } = useStore();
  const [kid, setKid] = useState<string>('alle');
  const [limit, setLimit] = useState(50);
  const list = data.entries.filter((e) => kid === 'alle' || e.kidId === kid).sort((a, b) => b.createdAt - a.createdAt);
  return (
    <section className="card">
      <div className="row-between">
        <h3>📜 Alle Einträge</h3>
        <select className="input" value={kid} onChange={(e) => setKid(e.target.value)}>
          <option value="alle">Alle Kinder</option>
          {data.kids.map((k) => (
            <option key={k.id} value={k.id}>
              {iconText(k.avatar)} {k.name}
            </option>
          ))}
        </select>
      </div>
      <ul className="entry-list">
        <AnimatePresence initial={false}>
          {list.slice(0, limit).map((e) => (
            <EntryRow key={e.id} e={e}>
              {e.status === 'approved' && (
                <button className="btn tiny" onClick={() => setStatus(e, 'undone')}>
                  ↩️ Rückgängig
                </button>
              )}
              {(e.status === 'undone' || e.status === 'rejected') && (
                <button className="btn tiny" onClick={() => setStatus(e, 'approved')}>
                  ↪️ Wiederherstellen
                </button>
              )}
              {e.status === 'pending' && (
                <>
                  <button className="btn tiny ok" onClick={() => setStatus(e, 'approved')}>
                    ✓
                  </button>
                  <button className="btn tiny no" onClick={() => setStatus(e, 'rejected')}>
                    ✕
                  </button>
                </>
              )}
            </EntryRow>
          ))}
        </AnimatePresence>
        {list.length === 0 && <li className="empty">Noch keine Einträge.</li>}
      </ul>
      {list.length > limit && (
        <button className="btn" onClick={() => setLimit((l) => l + 100)}>
          Mehr anzeigen
        </button>
      )}
    </section>
  );
}

function SettingsTab() {
  const { data, saveSettings, importData } = useStore();
  const s = data.settings;
  const [pin1, setPin1] = useState('');
  const [pin2, setPin2] = useState('');
  const [msg, setMsg] = useState('');
  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(''), 3000);
  };

  return (
    <>
      <section className="card">
        <h3>⚙️ Allgemein</h3>
        <label className="toggle">
          <input type="checkbox" checked={s.requireApproval} onChange={(e) => saveSettings({ requireApproval: e.target.checked })} />
          <span />
          Einträge müssen von Eltern bestätigt werden
        </label>
        <label className="toggle">
          <input type="checkbox" checked={s.sound} onChange={(e) => saveSettings({ sound: e.target.checked })} />
          <span />
          Sounds an
        </label>
        <div className="te-row wrap">
          <label>
            Übersichts-Monitor
            <select className="input" value={s.monitorTheme} onChange={(e) => saveSettings({ monitorTheme: e.target.value as typeof s.monitorTheme })}>
              <option value="auto">🌗 Automatisch</option>
              <option value="hell">☀️ Immer hell</option>
              <option value="dunkel">🌙 Immer dunkel</option>
            </select>
          </label>
          <label>
            Dunkel ab
            <NumberField min={0} max={23} value={s.darkFrom} onChange={(darkFrom) => saveSettings({ darkFrom })} /> Uhr
          </label>
          <label>
            bis
            <NumberField min={0} max={23} value={s.darkUntil} onChange={(darkUntil) => saveSettings({ darkUntil })} /> Uhr
          </label>
        </div>
        <div className="te-row wrap">
          <label>
            Monitor zeigt
            <select className="input" value={s.monitorPlan} onChange={(e) => saveSettings({ monitorPlan: e.target.value as typeof s.monitorPlan })}>
              <option value="wechsel">🔁 Punkte & Stundenplan abwechselnd</option>
              <option value="punkte">⭐ Nur Punkte</option>
              <option value="plan">📅 Nur Stundenplan</option>
            </select>
          </label>
          {s.monitorPlan === 'wechsel' && (
            <label>
              Wechsel alle
              <NumberField min={10} max={600} value={s.monitorPlanSek} onChange={(monitorPlanSek) => saveSettings({ monitorPlanSek })} /> Sek.
            </label>
          )}
        </div>
        <label>
          Punkte pro Meilenstein
          <NumberField min={4} max={100} value={s.milestoneSize} onChange={(milestoneSize) => saveSettings({ milestoneSize })} />
        </label>
      </section>

      <section className="card">
        <h3>🔑 PIN ändern</h3>
        <div className="te-row wrap">
          <input className="input" type="password" inputMode="numeric" placeholder="Neue PIN (4–8 Ziffern)" value={pin1} onChange={(e) => setPin1(e.target.value.replace(/\D/g, '').slice(0, 8))} />
          <input className="input" type="password" inputMode="numeric" placeholder="Wiederholen" value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, '').slice(0, 8))} />
          <button
            className="btn primary"
            disabled={pin1.length < 4 || pin1 !== pin2}
            onClick={async () => {
              saveSettings({ pinHash: await sha256(pin1) });
              setPin1('');
              setPin2('');
              flash('PIN geändert ✅');
            }}
          >
            Speichern
          </button>
        </div>
      </section>

      <SyncSetup />

      <section className="card">
        <h3>💾 Backup</h3>
        <div className="te-row wrap">
          <button className="btn" onClick={() => exportJSON(data)}>
            ⬇️ Backup (JSON)
          </button>
          <button className="btn" onClick={() => exportCSV(data)}>
            ⬇️ Einträge (CSV für Excel)
          </button>
          <label className="btn">
            ⬆️ Backup laden
            <input
              type="file"
              accept="application/json,.json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  const d = await readBackup(f);
                  if (await askConfirm(`Backup mit ${d.entries.length} Einträgen laden? Aktuelle Daten werden ersetzt.`, 'Laden', true)) {
                    await importData(d);
                    flash('Backup geladen ✅');
                  }
                } catch (err) {
                  showMessage('Fehler: ' + (err as Error).message);
                }
              }}
            />
          </label>
        </div>
        <button
          className="btn no"
          onClick={async () => {
            if ((await askConfirm('Wirklich ALLE Punkte und Einstellungen löschen? Vorher ein Backup machen!', 'Weiter', true)) && (await askConfirm('Ganz sicher? Das lässt sich nicht rückgängig machen.', 'Alles löschen', true)))
              importData(createDefaultData());
          }}
        >
          🧨 Alles zurücksetzen
        </button>
      </section>
      <AnimatePresence>
        {msg && (
          <motion.div className="toast" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}>
            {msg}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function SyncSetup() {
  const { sync, connectFirebase, disconnectFirebase } = useStore();
  const existing = loadFirebaseSetup();
  const [cfg, setCfg] = useState(existing ? JSON.stringify(existing.config, null, 2) : '');
  const [code, setCode] = useState(existing?.familyCode ?? '');
  const [err, setErr] = useState('');
  if (sync.kind === 'cloudflare')
    return (
      <section className="card">
        <h3>☁️ Geräte verbinden</h3>
        <p className="hint">
          Status: <SyncBadge /> {sync.detail && <code>{sync.detail}</code>}
        </p>
        <p className="hint">
          Die App läuft auf deinem Cloudflare-Server. Alle angemeldeten Geräte sehen die Punkte automatisch live. Der Übersichts-Monitor läuft unter
          <code>{location.origin}/monitor</code> und wird einmal mit dem Familien-Passwort angemeldet (bleibt dann ein Jahr angemeldet).
        </p>
        <CloudflareAccount />
      </section>
    );
  if (inArtifact)
    return (
      <section className="card">
        <h3>☁️ Geräte verbinden</h3>
        <p className="hint">
          Status: <SyncBadge /> {sync.detail && <code>{sync.detail}</code>}
        </p>
        <p className="hint">
          Die App läuft in Claude. Alle Geräte, die diesen Link geöffnet haben und mit deinem Claude-Konto angemeldet sind, sehen die Punkte automatisch live. Für den Übersichts-Monitor den Link mit
          <code>#monitor</code> am Ende öffnen.
        </p>
      </section>
    );
  const connect = async () => {
    const parsed = parseFirebaseConfig(cfg);
    if (!parsed) return setErr('Die Konfiguration konnte nicht gelesen werden. Bitte den ganzen firebaseConfig-Block einfügen.');
    if (code.trim().length < 6) return setErr('Der Familien-Code muss mindestens 6 Zeichen lang sein.');
    setErr('');
    await connectFirebase({ config: parsed, familyCode: code.trim() });
  };
  return (
    <section className="card">
      <h3>☁️ Geräte verbinden (Echtzeit-Sync)</h3>
      <p className="hint">
        Status: <SyncBadge /> {sync.detail && <code>{sync.detail}</code>}
      </p>
      {sync.kind === 'local' ? (
        <>
          <p className="hint">
            Damit Handys und Übersichts-Monitor live dieselben Punkte sehen, einmal ein kostenloses Firebase-Projekt anlegen (Anleitung in der README) und hier die Konfiguration einfügen. Auf allen Geräten
            denselben Familien-Code verwenden. Die Daten dieses Geräts werden beim ersten Verbinden hochgeladen.
          </p>
          <textarea className="input mono" rows={7} placeholder={'const firebaseConfig = {\n  apiKey: "…",\n  authDomain: "…",\n  projectId: "…",\n  …\n};'} value={cfg} onChange={(e) => setCfg(e.target.value)} />
          <input className="input" placeholder="Familien-Code (z. B. sonne-elia-levi-42)" value={code} onChange={(e) => setCode(e.target.value)} />
          {err && <p className="error">{err}</p>}
          <button className="btn primary" onClick={connect}>
            🔗 Verbinden
          </button>
        </>
      ) : (
        <>
          <p className="hint">
            Verbunden mit Projekt <b>{existing?.config.projectId}</b>, Familien-Code <b>{existing?.familyCode}</b>.
          </p>
          <button className="btn no" onClick={async () => (await askConfirm('Sync auf diesem Gerät trennen? Eine lokale Kopie bleibt erhalten.', 'Trennen', true)) && disconnectFirebase()}>
            Trennen
          </button>
        </>
      )}
    </section>
  );
}

function CloudflareAccount() {
  const SESSION = 'punkte-helden:session';
  const [legacy, setLegacy] = useState(false);
  const [open, setOpen] = useState(false);
  const [cur, setCur] = useState('');
  const [n1, setN1] = useState('');
  const [n2, setN2] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const headers = (): Record<string, string> => {
    const t = localStorage.getItem(SESSION);
    return t ? { 'content-type': 'application/json', 'x-session': t } : { 'content-type': 'application/json' };
  };
  useEffect(() => {
    fetch('/api/me', { cache: 'no-store', headers: headers() })
      .then((r) => r.json())
      .then((j) => setLegacy(!!j.legacyPassword))
      .catch(() => {});
  }, []);
  const save = async () => {
    setMsg('');
    if (n1.length < 8) return setMsg('Das neue Passwort braucht mindestens 8 Zeichen.');
    if (n1 !== n2) return setMsg('Die beiden neuen Passwörter sind nicht gleich.');
    setBusy(true);
    try {
      const r = await fetch('/api/passwort', { method: 'POST', headers: headers(), body: JSON.stringify({ current: cur, next: n1 }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.token) {
        localStorage.setItem(SESSION, j.token);
        setLegacy(false);
        setOpen(false);
        setCur('');
        setN1('');
        setN2('');
        setMsg('✅ Neues Passwort gespeichert. Alle anderen Geräte müssen sich neu anmelden.');
      } else setMsg(j.error || 'Das hat nicht geklappt.');
    } catch {
      setMsg('Keine Verbindung zum Server.');
    }
    setBusy(false);
  };
  return (
    <div className="pw-box">
      {legacy && (
        <p className="error">
          ⚠️ Es gilt noch das alte Familien-Passwort, dessen Prüfwert öffentlich im Code stand. Bitte jetzt ein neues Passwort festlegen.
        </p>
      )}
      {!open ? (
        <div className="te-row wrap">
          <button className="btn primary" onClick={() => setOpen(true)}>
            🔑 Familien-Passwort ändern
          </button>
          <a className="btn no" href="/login?logout=1">
            Dieses Gerät abmelden
          </a>
        </div>
      ) : (
        <div className="pw-form">
          <input className="input" type="password" autoComplete="current-password" placeholder="Bisheriges Passwort" value={cur} onChange={(e) => setCur(e.target.value)} />
          <input className="input" type="password" autoComplete="new-password" placeholder="Neues Passwort (mind. 8 Zeichen)" value={n1} onChange={(e) => setN1(e.target.value)} />
          <input className="input" type="password" autoComplete="new-password" placeholder="Neues Passwort wiederholen" value={n2} onChange={(e) => setN2(e.target.value)} />
          <div className="te-row wrap">
            <button className="btn primary" disabled={busy || !cur || !n1} onClick={save}>
              {busy ? 'Wird gespeichert…' : 'Speichern'}
            </button>
            <button className="btn" onClick={() => setOpen(false)}>
              Abbrechen
            </button>
          </div>
          <p className="hint">Groß-/Kleinschreibung spielt keine Rolle. Danach müssen sich alle anderen Geräte neu anmelden; der Übersichts-Monitor nicht.</p>
        </div>
      )}
      {msg && <p className="hint">{msg}</p>}
    </div>
  );
}
