// Punkte-Helden – Cloudflare Worker
// Liefert die gebaute App (dist/) aus und stellt unter /api/ einen kleinen
// Dokument-Speicher in D1 bereit (Bindung "DB"). Geräte holen Änderungen per
// /api/sync?since=<rev> ab, dadurch sehen Handy und Monitor alles live.
//
// Zugriff:
// - /monitor ist ohne Anmeldung erreichbar (nur lesen).
// - Alles andere (App, Punkte eintragen, Einstellungen) braucht das Familien-Passwort.
//   Passwort-Hash: Datenbank (im Eltern-Bereich änderbar) → Secret PASSWORD_HASH → Übergangs-Hash (siehe unten).
//   Angemeldete Geräte bleiben ein Jahr angemeldet (HttpOnly-Cookie).

const COLLS = new Set(['kids', 'tasks', 'entries', 'rewards', 'icons', 'timetables', 'changes', 'meta']);
const MAX_DOC = 1_500_000;
const MAX_OPS = 200;
const COOKIE = 'ph_session';
const SESSION_DAYS = 365;
const PBKDF2_ITER_LEGACY = 5000;
const PBKDF2_ITER = 100000; // Höchstwert, den Cloudflare Workers für PBKDF2 erlaubt
// Fest eingestelltes Familien-Passwort als "salt:hash" (PBKDF2-SHA256, 5000 Runden),
// berechnet aus dem normalisierten Passwort (klein geschrieben, siehe normalize()).
// Neues Passwort: node -e "const c=require('crypto'),s=c.randomBytes(16).toString('hex');console.log(s+':'+c.pbkdf2Sync('neues-passwort-klein',s,5000,32,'sha256').toString('hex'))"
// Ein neuer Hash meldet automatisch alle Geräte ab.
// ÜBERGANG: Dieser alte Hash stand öffentlich im Code. Er gilt nur, bis im Eltern-Bereich ein neues
// Passwort gesetzt wird (dann liegt der Hash nur noch in der Datenbank) oder das Secret PASSWORD_HASH existiert.
const LEGACY_PASSWORD_HASH = '2ccb8f1ca66bd5e15a9e2f7d0b513542:5c2395316dbb3c27951f457ac6771c63bb39329772aa6c92834f608c145e76de';

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS docs (coll TEXT NOT NULL, id TEXT NOT NULL, data TEXT, rev INTEGER NOT NULL, PRIMARY KEY (coll, id))',
  'CREATE INDEX IF NOT EXISTS docs_rev ON docs(rev)',
  'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v INTEGER NOT NULL)',
  "INSERT OR IGNORE INTO meta (k, v) VALUES ('rev', 0)",
  'CREATE TABLE IF NOT EXISTS auth (k TEXT PRIMARY KEY, v TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS cache (k TEXT PRIMARY KEY, v TEXT NOT NULL, t INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS login_fail (ip TEXT PRIMARY KEY, n INTEGER NOT NULL, t INTEGER NOT NULL)',
];

let schemaReady = false;
async function ensureSchema(db) {
  if (schemaReady) return;
  await db.batch(SCHEMA.map((s) => db.prepare(s)));
  schemaReady = true;
}

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

const redirect = (to, headers = {}) => new Response(null, { status: 302, headers: { location: to, 'cache-control': 'no-store', ...headers } });

// ---------- Anmeldung ----------
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const randomHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));

async function getAuth(db, k) {
  const r = await db.prepare('SELECT v FROM auth WHERE k = ?').bind(k).first();
  return r ? r.v : null;
}

async function hashPassword(pw, salt, iterations = PBKDF2_ITER) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations }, key, 256);
  return hex(bits);
}

/** Aktuell gültiger Passwort-Hash: Datenbank (im Eltern-Bereich gesetzt) → Secret PASSWORD_HASH → alter Übergangs-Hash */
async function currentPassword(db, env) {
  const parse = (v) => {
    const parts = String(v || '').split(':');
    if (parts.length === 3 && /^\d+$/.test(parts[0])) return { iter: +parts[0], salt: parts[1], hash: parts[2] };
    if (parts.length === 2) return { iter: PBKDF2_ITER_LEGACY, salt: parts[0], hash: parts[1] };
    return null;
  };
  return parse(await getAuth(db, 'password')) || parse(env && env.PASSWORD_HASH) || parse(LEGACY_PASSWORD_HASH);
}

function sameString(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function sessionKey(db) {
  let k = await getAuth(db, 'session_key');
  if (!k) {
    k = randomHex(32);
    await db.prepare('INSERT OR IGNORE INTO auth (k, v) VALUES (?, ?)').bind('session_key', k).run();
    k = await getAuth(db, 'session_key');
  }
  return k;
}

async function sign(db, payload) {
  const key = await crypto.subtle.importKey('raw', enc.encode(await sessionKey(db)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(payload)));
}

// Sitzungen hängen am Passwort: neues Passwort = alle Geräte abgemeldet
const sessionPayload = (exp, pw) => exp + '|' + pw.salt;

async function makeToken(db, env) {
  const exp = String(Date.now() + SESSION_DAYS * 864e5);
  return exp + '.' + (await sign(db, sessionPayload(exp, await currentPassword(db, env))));
}
const cookieFor = (token) => `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`;
const clearCookie = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

// Anmeldung per Cookie oder (falls der Browser keine Cookies behält) per Header x-session
async function validToken(db, env, token) {
  const m = /^([0-9]+)\.([0-9a-f]{64})$/.exec(token || '');
  if (!m || Number(m[1]) < Date.now()) return false;
  return sameString(m[2], await sign(db, sessionPayload(m[1], await currentPassword(db, env))));
}
async function loggedIn(req, db, env) {
  const c = (req.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([^;]+)'));
  if (c && (await validToken(db, env, c[1]))) return true;
  return validToken(db, env, req.headers.get('x-session'));
}

// Verzeiht Groß/Klein, Umlaute (ö = oe), Leerzeichen statt Bindestrich und lange Striche vom iPhone
function normalize(pw) {
  return pw
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[\s\u2010-\u2015\u2212_]+/g, '-');
}

async function checkPassword(db, env, pw) {
  const cur = await currentPassword(db, env);
  return !!cur && sameString(cur.hash, await hashPassword(normalize(pw), cur.salt, cur.iter));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Schutz gegen Passwort-Raten: max. 10 Fehlversuche je Adresse in 15 Minuten ----------
const FAIL_MAX = 10;
const FAIL_WINDOW = 15 * 60e3;
const clientIp = (req) => (req.headers.get('cf-connecting-ip') || 'unbekannt').slice(0, 64);
async function isLocked(db, req) {
  const r = await db.prepare('SELECT n, t FROM login_fail WHERE ip = ?').bind(clientIp(req)).first();
  return !!r && Date.now() - r.t < FAIL_WINDOW && r.n >= FAIL_MAX;
}
async function noteFail(db, req) {
  const now = Date.now();
  await db
    .prepare('INSERT INTO login_fail (ip, n, t) VALUES (?, 1, ?) ON CONFLICT(ip) DO UPDATE SET n = CASE WHEN ? - t > ? THEN 1 ELSE n + 1 END, t = CASE WHEN ? - t > ? THEN ? ELSE t END')
    .bind(clientIp(req), now, now, FAIL_WINDOW, now, FAIL_WINDOW, now)
    .run();
  // Alte Einträge gelegentlich aufräumen
  if (Math.random() < 0.05) await db.prepare('DELETE FROM login_fail WHERE ? - t > ?').bind(now, FAIL_WINDOW).run();
}
const clearFails = (db, req) => db.prepare('DELETE FROM login_fail WHERE ip = ?').bind(clientIp(req)).run();
const tooMany = () => json({ error: 'Zu viele Fehlversuche. Bitte in 15 Minuten erneut versuchen.' }, 429);

// ---------- Schulkalender (ICS aus der Elternnachricht-App) ----------
// Die Links sind persönlich und bleiben auf dem Server: Der Worker holt die Kalender,
// die Geräte bekommen nur die Termine. Ändern im Eltern-Bereich → 📅 Stundenplan.
// Keine persönlichen Links im Code (öffentliches Repo): Startwerte kommen aus dem Cloudflare-Secret
// ICS_SOURCES (JSON-Liste [{"kidId":"…","url":"https://…"}]) oder werden im Eltern-Bereich eingetragen.
function envJson(env, name) {
  try {
    const v = env && env[name];
    return v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
}
const defaultIcs = (env) => {
  const list = envJson(env, 'ICS_SOURCES');
  return Array.isArray(list) ? list : [];
};
// Startpläne stehen nicht im öffentlichen Code (Kinder- und Lehrerdaten). Optional als Cloudflare-Secret
// TIMETABLES (JSON-Liste wie früher, mit "match"); sonst im Eltern-Bereich → 📅 Stundenplan pflegen.

async function seedTimetables(db, env) {
  if (await getAuth(db, 'tt_seeded')) return;
  const DEFAULT_TIMETABLES = envJson(env, 'TIMETABLES');
  if (!Array.isArray(DEFAULT_TIMETABLES) || !DEFAULT_TIMETABLES.length) return;
  const { results: have } = await db.prepare("SELECT id FROM docs WHERE coll = 'timetables' AND data IS NOT NULL").all();
  const { results: kids } = await db.prepare("SELECT id, data FROM docs WHERE coll = 'kids' AND data IS NOT NULL").all();
  if (!kids.length) return; // noch keine Kinder angelegt: später nochmal
  const ops = [];
  for (const t of DEFAULT_TIMETABLES) {
    const kid = kids.find((k) => new RegExp('\\b' + t.match, 'i').test(k.id + ' ' + (JSON.parse(k.data).name || '')));
    if (!kid || have.some((h) => h.id === kid.id)) continue;
    const { match, ...rest } = t;
    ops.push({ op: 'put', coll: 'timetables', id: kid.id, data: { ...rest, id: kid.id, kidId: kid.id } });
  }
  const stmts = ops.map((op) => opToStmt(db, op));
  if (stmts.length) await db.batch([db.prepare("UPDATE meta SET v = v + 1 WHERE k = 'rev'"), ...stmts]);
  await db.prepare('INSERT OR IGNORE INTO auth (k, v) VALUES (?, ?)').bind('tt_seeded', '1').run();
}

const CAL_TTL = 3600e3; // jede Stunde neu holen
const CAL_TZ = 'Europe/Berlin';

async function icsSources(db, env) {
  const raw = await getAuth(db, 'ics_sources');
  if (!raw) return defaultIcs(env);
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : defaultIcs(env);
  } catch {
    return defaultIcs(env);
  }
}

function icsUnescape(v) {
  return v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim();
}

const p2 = (n) => String(n).padStart(2, '0');
const berlinFmt = new Intl.DateTimeFormat('en-CA', { timeZone: CAL_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function berlinWall(ms) {
  const parts = Object.fromEntries(berlinFmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** ICS-Zeit → { day: 'YYYY-MM-DD', wall: 'YYYY-MM-DDTHH:MM' | null } in Berliner Ortszeit */
function icsTime(value, params) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const day = `${m[1]}-${m[2]}-${m[3]}`;
  if (!m[4] || /VALUE=DATE(?!-)/i.test(params)) return { day, wall: null };
  if (m[7]) {
    const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
    const wall = berlinWall(ms);
    return { day: wall.slice(0, 10), wall };
  }
  // TZID=Europe/Berlin oder ohne Zone: als Ortszeit nehmen
  return { day, wall: `${day}T${m[4]}:${m[5]}` };
}

function addDay(day, n) {
  const d = new Date(day + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function parseIcs(text, kidId) {
  const lines = text.replace(/\r\n|\r/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const out = [];
  let ev = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') ev = {};
    else if (line === 'END:VEVENT') {
      if (ev && ev.start && ev.title && !/^CANCELLED$/i.test(ev.status || '')) {
        const allDay = !ev.start.wall;
        let end;
        if (allDay) {
          // DTEND ist bei ganztägigen Terminen der Tag danach
          end = ev.end ? addDay(ev.end.day, -1) : ev.start.day;
          if (end < ev.start.day) end = ev.start.day;
        } else end = ev.end?.wall || ev.start.wall;
        out.push({
          id: (ev.uid || ev.title + ev.start.day) + '|' + kidId,
          title: ev.title,
          start: allDay ? ev.start.day : ev.start.wall,
          end,
          allDay,
          ...(ev.location ? { location: ev.location } : {}),
          kidIds: [kidId],
        });
      }
      ev = null;
    } else if (ev) {
      const i = line.indexOf(':');
      if (i < 0) continue;
      const head = line.slice(0, i);
      const value = line.slice(i + 1);
      const [name, ...rest] = head.split(';');
      const params = rest.join(';');
      const key = name.toUpperCase();
      if (key === 'DTSTART') ev.start = icsTime(value, params);
      else if (key === 'DTEND') ev.end = icsTime(value, params);
      else if (key === 'SUMMARY') ev.title = icsUnescape(value);
      else if (key === 'LOCATION') ev.location = icsUnescape(value);
      else if (key === 'UID') ev.uid = value.trim();
      else if (key === 'STATUS') ev.status = value.trim();
    }
  }
  return out;
}

async function loadCalendar(db, env, force) {
  const row = await db.prepare("SELECT v, t FROM cache WHERE k = 'calendar'").first();
  if (row && !force && Date.now() - row.t < CAL_TTL) return JSON.parse(row.v);
  const sources = await icsSources(db, env);
  const from = addDay(new Date().toISOString().slice(0, 10), -7);
  const to = addDay(from, 200);
  const results = await Promise.all(
    sources.map(async (src) => {
      try {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 10000);
        const r = await fetch(src.url, { signal: ctl.signal, headers: { accept: 'text/calendar, */*' } });
        clearTimeout(timer);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const text = await r.text();
        if (!text.includes('BEGIN:VCALENDAR')) throw new Error('Kein Kalender');
        return { ok: true, events: parseIcs(text, src.kidId || '') };
      } catch (e) {
        return { ok: false, error: (src.kidId || 'Kalender') + ': ' + String((e && e.message) || e) };
      }
    }),
  );
  const okAll = results.every((x) => x.ok);
  if (!okAll && row) {
    // Fehler beim Holen: alten Stand weiter zeigen, später erneut versuchen
    const old = JSON.parse(row.v);
    return { ...old, stale: true, errors: results.filter((x) => !x.ok).map((x) => x.error) };
  }
  const events = results
    .flatMap((x) => x.events || [])
    .filter((e) => e.end.slice(0, 10) >= from && e.start.slice(0, 10) <= to)
    .sort((a, b) => a.start.localeCompare(b.start));
  const cal = { updated: Date.now(), events, errors: results.filter((x) => !x.ok).map((x) => x.error) };
  await db.prepare("INSERT INTO cache (k, v, t) VALUES ('calendar', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, t = excluded.t").bind(JSON.stringify(cal), okAll ? Date.now() : Date.now() - CAL_TTL + 15 * 60e3).run();
  return cal;
}

// ---------- Daten ----------
const REV = "(SELECT v FROM meta WHERE k = 'rev')";

function opToStmt(db, op) {
  if (!op || !COLLS.has(op.coll)) throw new Error('Unbekannte Sammlung');
  if (op.op === 'clear') {
    return db.prepare(`UPDATE docs SET data = NULL, rev = ${REV} WHERE coll = ? AND data IS NOT NULL`).bind(op.coll);
  }
  if (typeof op.id !== 'string' || !op.id || op.id.length > 200) throw new Error('Ungültige ID');
  if (op.op === 'del') {
    return db.prepare(`UPDATE docs SET data = NULL, rev = ${REV} WHERE coll = ? AND id = ?`).bind(op.coll, op.id);
  }
  if (op.op === 'put') {
    const data = JSON.stringify(op.data ?? null);
    if (data.length > MAX_DOC) throw new Error('Eintrag zu groß');
    return db
      .prepare(`INSERT INTO docs (coll, id, data, rev) VALUES (?, ?, ?, ${REV}) ON CONFLICT(coll, id) DO UPDATE SET data = excluded.data, rev = excluded.rev`)
      .bind(op.coll, op.id, data);
  }
  throw new Error('Unbekannte Operation');
}

// Ohne Anmeldung (öffentlicher Monitor) keine Stundenpläne herausgeben
const PRIVATE_COLLS = new Set(['timetables', 'changes']);

function toDoc(r, hideSecrets) {
  if (r.data === null) return { coll: r.coll, id: r.id, data: null };
  const data = JSON.parse(r.data);
  // Ohne Anmeldung (Monitor) den PIN-Hash des Eltern-Bereichs nicht herausgeben
  if (hideSecrets && r.coll === 'meta' && r.id === 'settings' && data) delete data.pinHash;
  return { coll: r.coll, id: r.id, data };
}

async function handleApi(req, env, path) {
  if (path === '/api/ping') return json({ app: 'punkte-helden', login: true });
  if (!env.DB) return json({ error: 'D1-Bindung "DB" fehlt' }, 500);
  const db = env.DB;
  await ensureSchema(db);
  const method = req.method;

  if (method === 'GET' && path === '/api/me') {
    return json({ loggedIn: await loggedIn(req, db, env), passwordSet: true, legacyPassword: !(await getAuth(db, 'password')) && !env.PASSWORD_HASH });
  }

  if (method === 'POST' && path === '/api/login') {
    const body = await req.json().catch(() => ({}));
    const pw = typeof body.password === 'string' ? body.password.slice(0, 500) : '';
    if (await isLocked(db, req)) return tooMany();
    if (!(await checkPassword(db, env, pw))) {
      await noteFail(db, req);
      await sleep(600);
      return json({ error: 'Falsches Passwort.' }, 401);
    }
    await clearFails(db, req);
    const token = await makeToken(db, env);
    return json({ ok: true, token }, 200, { 'set-cookie': cookieFor(token) });
  }

  // Familien-Passwort ändern: nur angemeldet und mit dem bisherigen Passwort. Meldet alle anderen Geräte ab.
  if (method === 'POST' && path === '/api/passwort') {
    if (!(await loggedIn(req, db, env))) return json({ error: 'Bitte anmelden.', code: 'login' }, 401);
    const body = await req.json().catch(() => ({}));
    const current = typeof body.current === 'string' ? body.current.slice(0, 500) : '';
    const next = typeof body.next === 'string' ? normalize(body.next) : '';
    if (await isLocked(db, req)) return tooMany();
    if (!(await checkPassword(db, env, current))) {
      await noteFail(db, req);
      await sleep(600);
      return json({ error: 'Das bisherige Passwort stimmt nicht.' }, 401);
    }
    if (next.length < 8 || next.length > 200) return json({ error: 'Das neue Passwort braucht mindestens 8 Zeichen.' }, 400);
    const salt = randomHex(16);
    const value = PBKDF2_ITER + ':' + salt + ':' + (await hashPassword(next, salt, PBKDF2_ITER));
    await db.prepare('INSERT INTO auth (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind('password', value).run();
    const token = await makeToken(db, env);
    return json({ ok: true, token }, 200, { 'set-cookie': cookieFor(token) });
  }

  if (path === '/api/logout') {
    return method === 'GET' ? redirect('/login', { 'set-cookie': clearCookie }) : json({ ok: true }, 200, { 'set-cookie': clearCookie });
  }

  const isIn = await loggedIn(req, db, env);

  if (method === 'GET' && path === '/api/sync') {
    if (isIn) await seedTimetables(db, env).catch(() => {});
    const since = Math.max(0, parseInt(new URL(req.url).searchParams.get('since') || '0', 10) || 0);
    const [rev, rows] = await db.batch([
      db.prepare("SELECT v FROM meta WHERE k = 'rev'"),
      since === 0
        ? db.prepare('SELECT coll, id, data FROM docs WHERE data IS NOT NULL')
        : db.prepare('SELECT coll, id, data FROM docs WHERE rev > ?').bind(since),
    ]);
    const current = Number(rev.results[0]?.v ?? 0);
    const visible = (r) => isIn || !PRIVATE_COLLS.has(r.coll);
    if (since > current) {
      // Server wurde zurückgesetzt: Gerät soll komplett neu laden
      const { results } = await db.prepare('SELECT coll, id, data FROM docs WHERE data IS NOT NULL').all();
      return json({ rev: current, full: true, reset: true, docs: results.filter(visible).map((r) => toDoc(r, !isIn)) });
    }
    return json({ rev: current, full: since === 0, docs: rows.results.filter(visible).map((r) => toDoc(r, !isIn)) });
  }

  // Termine aus den Schulkalendern: nur angemeldet (die Links selbst verlassen den Server nie)
  if (method === 'GET' && path === '/api/kalender') {
    if (!isIn) return json({ error: 'Bitte anmelden.', code: 'login' }, 401);
    const force = new URL(req.url).searchParams.has('neu');
    return json(await loadCalendar(db, env, force));
  }

  // Kalender-Links lesen/ändern: nur angemeldet
  if (path === '/api/kalender/quellen') {
    if (!isIn) return json({ error: 'Bitte anmelden.', code: 'login' }, 401);
    if (method === 'GET') return json({ sources: await icsSources(db, env) });
    if (method === 'POST') {
      const body = await req.json().catch(() => null);
      const list = Array.isArray(body?.sources) ? body.sources : null;
      if (!list || list.length > 6) return json({ error: 'Ungültige Liste' }, 400);
      const clean = [];
      for (const x of list) {
        const url = String(x?.url || '').trim().replace(/^webcals?:\/\//i, 'https://');
        if (!url) continue;
        if (!/^https:\/\/[^\s]+$/i.test(url) || url.length > 500) return json({ error: 'Bitte einen https-Link eintragen.' }, 400);
        clean.push({ kidId: String(x?.kidId || '').slice(0, 100), url });
      }
      await db.prepare('INSERT INTO auth (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind('ics_sources', JSON.stringify(clean)).run();
      await db.prepare("DELETE FROM cache WHERE k = 'calendar'").run();
      return json({ ok: true, sources: clean });
    }
  }

  if (method === 'POST' && path === '/api/batch') {
    if (!isIn) return json({ error: 'Bitte anmelden.', code: 'login' }, 401);
    const body = await req.json().catch(() => null);
    const ops = Array.isArray(body?.ops) ? body.ops : null;
    if (!ops || !ops.length) return json({ error: 'Keine Änderungen' }, 400);
    if (ops.length > MAX_OPS) return json({ error: 'Zu viele Änderungen auf einmal' }, 400);
    let stmts;
    try {
      stmts = ops.map((op) => opToStmt(db, op));
    } catch (e) {
      return json({ error: e.message }, 400);
    }
    const res = await db.batch([db.prepare("UPDATE meta SET v = v + 1 WHERE k = 'rev'"), ...stmts, db.prepare("SELECT v FROM meta WHERE k = 'rev'")]);
    return json({ ok: true, rev: Number(res[res.length - 1].results[0].v) });
  }

  return json({ error: 'Nicht gefunden' }, 404);
}

// ---------- Sicherheits-Header (R4) ----------
function csp(nonce) {
  return [
    "default-src 'self'",
    "script-src 'self'" + (nonce ? ` 'nonce-${nonce}'` : ''),
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", // React/Framer setzen Inline-Styles
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

function withSecurity(resp, nonce) {
  const r = new Response(resp.body, resp);
  const h = r.headers;
  h.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Referrer-Policy', 'same-origin');
  h.set('X-Frame-Options', 'DENY');
  h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  if ((h.get('content-type') || '').includes('text/html')) h.set('Content-Security-Policy', csp(nonce));
  return r;
}

// ---------- Seiten ----------
function loginPage(setup, nonce) {
  const title = setup ? 'Familien-Passwort festlegen' : 'Anmelden';
  const hint = setup
    ? 'Lege einmal ein Passwort für die Familie fest (mind. 6 Zeichen). Damit meldet ihr Handys und Tablets an. Der Übersichts-Monitor unter <b>/monitor</b> braucht kein Passwort.'
    : 'Zum Punkte-Sammeln und für den Eltern-Bereich bitte das Familien-Passwort eingeben. Das Gerät bleibt danach angemeldet.';
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Punkte-Helden – ${title}</title><meta name="theme-color" content="#ff8a00"><link rel="icon" href="/icons/icon.svg">
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;font-family:"Baloo 2",ui-rounded,system-ui,-apple-system,sans-serif;
background:linear-gradient(160deg,#fff3d6 0%,#ffe0f0 50%,#dff4ff 100%) fixed;color:#2b2250}
.card{width:100%;max-width:400px;background:#fff;border-radius:28px;padding:30px 26px;box-shadow:0 18px 50px rgba(80,40,140,.18);text-align:center}
.logo{font-size:64px;line-height:1;animation:b 2.4s ease-in-out infinite}@keyframes b{50%{transform:translateY(-8px) rotate(6deg)}}
h1{margin:12px 0 6px;font-size:28px}p{margin:0 0 20px;color:#6b6290;font-size:15px;line-height:1.45}
input{width:100%;font:inherit;font-size:18px;padding:14px 16px;border-radius:16px;border:2px solid #eadff7;margin-bottom:12px;outline:none;color:#2b2250}
input:focus{border-color:#ff8a00}
button{width:100%;font:inherit;font-size:19px;font-weight:800;padding:14px;border:0;border-radius:16px;color:#fff;cursor:pointer;
background:linear-gradient(135deg,#ff8a00,#ff4fa0);box-shadow:0 8px 20px rgba(255,120,60,.35)}
button:disabled{opacity:.6}.err{color:#e5484d;font-weight:700;min-height:22px;margin:4px 0 8px}
a{color:#7b61ff;font-weight:700;text-decoration:none}
.pwrow{position:relative}.pwrow input{padding-right:56px}.eye{position:absolute;right:6px;top:6px;width:44px;height:44px;padding:0;font-size:22px;background:none;box-shadow:none;border-radius:12px}.mon{margin-top:18px;font-size:15px}
</style></head><body><form class="card" id="f">
<div class="logo">⭐</div><h1>${title}</h1><p>${hint}</p>
<div class="pwrow"><input type="password" id="pw" placeholder="Passwort" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" autofocus required>
<button type="button" class="eye" id="eye" aria-label="Passwort anzeigen">👁️</button></div>
<div class="err" id="err"></div><button id="b">Anmelden</button>
<div class="mon"><a href="/monitor">📺 Zum Übersichts-Monitor</a></div></form>
<script nonce="${nonce}">
const $=(i)=>document.getElementById(i),f=$('f'),err=$('err'),b=$('b'),pw=$('pw'),eye=$('eye');
const KEY='punkte-helden:session';
const me=async()=>{const t=localStorage.getItem(KEY)||'';const r=await fetch('/api/me',{cache:'no-store',headers:t?{'x-session':t}:{}});return r.ok?(await r.json()).loggedIn:false};
const nx=(new URLSearchParams(location.search).get('next')||'/');const go=()=>{b.textContent='✓ Angemeldet – App wird geladen…';location.replace(/^\\/[a-z]*$/.test(nx)?nx:'/')};
eye.onclick=()=>{const show=pw.type==='password';pw.type=show?'text':'password';eye.textContent=show?'🙈':'👁️';pw.focus()};
(async()=>{const q=new URLSearchParams(location.search);
 if(q.has('logout')){localStorage.removeItem(KEY);await fetch('/api/logout',{method:'POST'}).catch(()=>{});history.replaceState(null,'','/login');return}
 try{if(await me())go()}catch{}})();
f.onsubmit=async(e)=>{e.preventDefault();err.textContent='';b.disabled=true;b.textContent='Wird geprüft…';
 try{const r=await fetch('/api/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({password:pw.value})});
  const j=await r.json().catch(()=>({}));
  if(r.ok&&j.token){localStorage.setItem(KEY,j.token);if(await me()){go();return}err.textContent='Angemeldet, aber dieser Browser speichert nichts (privater Modus?).'}
  else err.textContent=j.error||('Anmeldung fehlgeschlagen ('+r.status+').')}
 catch{err.textContent='Keine Verbindung zum Server.'}
 b.disabled=false;b.textContent='Anmelden'};
</script></body></html>`;
}

const html = (body) => new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });

async function handlePage(req, env, url) {
  const path = url.pathname;
  const db = env.DB;
  await ensureSchema(db);

  if (path === '/login') {
    const nonce = randomHex(16);
    return withSecurity(html(loginPage(false, nonce)), nonce);
  }
  if (path === '/monitor/') return redirect('/monitor');
  if (path === '/stundenplan/') return redirect('/stundenplan');
  if (path === '/stundenplan') {
    // Stundenplan im Vollbild: die App prüft die Anmeldung und leitet sonst zu /login?next=/stundenplan
    return env.ASSETS.fetch(new Request(new URL('/', url), req));
  }
  if (path === '/monitor') {
    // Gleiche App, startet aber nur mit dem Übersichts-Monitor
    return env.ASSETS.fetch(new Request(new URL('/', url), req));
  }
  // Startseite: Die App prüft die Anmeldung selbst (/api/me) und leitet sonst zu /login.
  // Die Daten schützt die API: Schreiben nur angemeldet.
  return env.ASSETS.fetch(req);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;
    try {
      if (path.startsWith('/api/')) return withSecurity(await handleApi(req, env, path));
      if (env.DB && (path === '/' || path === '/index.html' || path === '/login' || path === '/monitor' || path === '/monitor/' || path === '/stundenplan' || path === '/stundenplan/')) {
        const r = await handlePage(req, env, url);
        return r.headers.has('Content-Security-Policy') ? r : withSecurity(r);
      }
    } catch (e) {
      return withSecurity(json({ error: String((e && e.message) || e) }, 500));
    }
    return withSecurity(env.ASSETS ? await env.ASSETS.fetch(req) : new Response('Nicht gefunden', { status: 404 }));
  },
};
