# SECURITY-STATUS

- Geprüfte Regelversion: 1.0 (SICHERHEITSREGELN.md, Stand 2026-12-13)
- Letzte Prüfung: 2026-12-13 (Vollprüfung, Branch `sicherheit/v1.0`)
- Ampel: **Gelb** – kritische/hohe Code-Befunde behoben; offen sind Schritte, die nur der Mensch erledigen kann (Repo privat, Links/Passwort erneuern) und Mittel-Befunde

## Inventar
- Live: https://punkte-helden.familyhub-ed0.workers.dev/ (Cloudflare-Konto Familyhub, Worker `punkte-helden`)
- Typ: PWA (React/Vite) + Cloudflare Worker `punkte-helden` mit D1-Datenbank `punkteliste`
- Veröffentlichung: Cloudflare (Familyhub) ist mit dem Repo verbunden und baut `main`; die GitHub Action ist nur noch Build-Prüfung ohne Zugangsdaten (R1: weniger Secrets)
- Einstiegspunkte: `/`, `/login`, `/monitor` (mit Anmeldung), `/stundenplan`, `/api/ping`, `/api/me`, `/api/login`, `/api/logout`, `/api/passwort`, `/api/sync`, `/api/batch`, `/api/kalender`, `/api/kalender/quellen`
- Externe Dienste: Elternnachricht-Kalender (ICS, serverseitig abgerufen), Google Fonts
- Geheimnisse: Familien-Passwort (Hash), Kalender-Links, Sitzungsschlüssel (D1), GitHub-Secret `CLOUDFLARE_API_TOKEN`

## Befunde
| Schwere | Regel | Datei | Problem | Status |
|---|---|---|---|---|
| Kritisch | R1/R6 | worker/index.js (`DEFAULT_ICS`, `DEFAULT_TIMETABLES`) | Persönliche Schulkalender-Links sowie Klassen und Lehrernamen standen im Code eines **öffentlichen** Repos | Im Code behoben (Secrets `ICS_SOURCES`/`TIMETABLES`). **In der Git-Historie weiterhin sichtbar → Links erneuern, Repo privat** |
| Hoch | R1/R2 | worker/index.js (`PASSWORD_HASH`) | Prüfwert des Familien-Passworts öffentlich, nur 5000 PBKDF2-Runden → offline erratbar | Behoben: Passwort im Eltern-Bereich änderbar, 100000 Runden, Hash nur in D1, alter Hash läuft danach aus. **Passwort jetzt ändern** |
| Hoch | R2 | worker/index.js `/api/login` | Kein Rate-Limit (nur 600 ms Pause, parallele Versuche unbegrenzt) | Behoben: Sperre nach 10 Fehlversuchen je IP / 15 min |
| Mittel | R4 | worker/index.js | Keine Security-Header (CSP, HSTS, nosniff, Referrer, frame-ancestors) | Behoben (CSP mit Nonce auf der Login-Seite) |
| Mittel | R2/R6 | `/api/sync` ohne Anmeldung | Monitor war ohne Passwort erreichbar: Namen, Punkte und hochgeladene Bilder der Kinder für jeden mit der Adresse lesbar | Behoben: keine Daten ohne Anmeldung, auch der Monitor meldet sich mit dem Familien-Passwort an |
| Mittel | R2 | worker/index.js (Sitzungen) | Abmelden löscht nur das Cookie; das Token bleibt bis zu 1 Jahr gültig (auch in localStorage als `x-session`) | Offen – Vorschlag: Sitzungsliste in D1, Abmelden serverseitig, kürzere Laufzeit |
| Mittel | R2 | src/screens/Parent.tsx | Eltern-PIN wird nur in der App geprüft; jedes angemeldete Gerät kann per API Einträge bestätigen | Offen – Vorschlag: Eltern-Aktionen serverseitig mit PIN absichern |
| Mittel | R3 | `/api/kalender/quellen` | Beliebige https-Adressen werden serverseitig abgerufen (nur angemeldet) | Offen – Vorschlag: Allowlist (elternnachricht.de, icloud.com, calendar.google.com) |
| Mittel | R5 | package.json | Rest-Meldungen von npm audit: `firebase` (nur Node-seitig relevant), `react-router-dom` 6, `vite` 5 (nur Entwicklungsserver) – Fix nur mit Major-Update | Offen – Vorschlag: Firebase-Abhängigkeit entfernen (auf Cloudflare ungenutzt), react-router/vite gezielt aktualisieren |
| Niedrig | R6 | worker/index.js (catch) | Fehlertexte gehen bei 500 im Klartext an den Client | Offen – Vorschlag: allgemeine Meldung, Details nur ins Log |
| Niedrig | R5 | index.html | Google Fonts ohne Integrity-Hash | Offen – Vorschlag: Schrift selbst hosten |

## Schnelltests (lokal, `wrangler dev --local`, eigenes Test-Passwort)
- Schreiben, Lesen (`/api/sync`), Kalender, Stundenpläne ohne Anmeldung → 401 ✔
- `/monitor` ohne Anmeldung → Login-Seite, danach zurück zum Monitor ✔
- Login mit leer / 3000 Zeichen / `' OR 1=1 --` / `<script>` → 401 ✔
- 10 Fehlversuche → 429, auch für das richtige Passwort ✔
- Passwortwechsel: falsches altes → 401, zu kurz → 400, danach anderes Gerät abgemeldet, altes Passwort ungültig ✔
- Unbekannte Sammlung über `/api/batch` → abgelehnt ✔
- App, Login und Monitor im Browser ohne CSP-Verstöße ✔

## To-dos für mich
1. **Repository `boasroppelt1-cmyk/punkte-helden` auf privat stellen** (Settings → General → Danger Zone → Change visibility).
2. **Kalender-Links erneuern**: In der Elternnachricht-App für beide Kinder neue Kalender-Links erzeugen (die alten stehen in der öffentlichen Git-Historie) und im Eltern-Bereich → 📅 Stundenplan eintragen.
3. **Familien-Passwort ändern**: Eltern-Bereich → ⚙️ Einstellungen → Geräte verbinden → „Familien-Passwort ändern“ (mind. 8 Zeichen, nicht erratbar).
4. Pull Request `sicherheit/v1.0` prüfen und mergen (danach veröffentlicht GitHub automatisch).
5. Übersichts-Monitor nach dem Update einmal mit dem Familien-Passwort anmelden.
6. ~~Alten Worker `punkte-helden-app` löschen~~ ✔ erledigt (2026-12-13, Datenbank im alten Konto bleibt erhalten). GitHub-Secret `CLOUDFLARE_API_TOKEN` und Branch `aufraeumen/alter-worker` noch löschen.
7. GitHub: Settings → Code security → Dependabot alerts/security updates und Secret scanning einschalten.
