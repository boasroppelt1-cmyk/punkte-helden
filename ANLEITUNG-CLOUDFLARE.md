# Punkte-Helden auf Cloudflare

## Veröffentlichen im Konto „Familyhub“ (einmalig, geht am Handy)

1. **Konto-ID holen:** Im [Cloudflare-Dashboard](https://dash.cloudflare.com) oben das Konto **Familyhub** wählen. Die Konto-ID steht rechts unter „Account ID“ (bzw. in der Adresse: `dash.cloudflare.com/<Konto-ID>/…`).
2. **API-Token erstellen:** Profil (oben rechts) → **API-Tokens** → **Token erstellen** → Vorlage **„Cloudflare Workers bearbeiten“** → bei „Kontoressourcen“ **Familyhub** wählen → Token erstellen → kopieren.
3. **In GitHub eintragen:** Repository `boasroppelt1-cmyk/punkte-helden` → **Settings → Secrets and variables → Actions → New repository secret**:
   - `CLOUDFLARE_API_TOKEN` = der Token aus Schritt 2
   - `CLOUDFLARE_ACCOUNT_ID` = die Konto-ID aus Schritt 1
4. **Starten:** Repository → **Actions** → „Auf Cloudflare veröffentlichen“ → **Run workflow**. Nach 1–2 Minuten ist die App online unter `https://punkte-helden-app.<familyhub-subdomain>.workers.dev`. Die Datenbank `punkteliste` legt der erste Deploy im Konto Familyhub automatisch an.

Danach wird jede Änderung auf `main` automatisch veröffentlicht.

**Punkte mitnehmen:** Das neue Konto startet mit leerer Datenbank. In der bisherigen Version Eltern-Bereich → Backup → JSON herunterladen, in der neuen Version Eltern-Bereich → Backup → laden.


Die App läuft als **Cloudflare Worker**. Der Worker liefert die Seite aus und speichert alle Punkte in der **D1-Datenbank `punkteliste`**. Alle Geräte (Handys, Tablet, Übersichts-Monitor) sehen Änderungen nach etwa 2–3 Sekunden. Ohne Netz läuft die App weiter und lädt später hoch.

Kosten: Der kostenlose Tarif reicht (100.000 Anfragen pro Tag; ein Monitor, der rund um die Uhr läuft, braucht etwa 35.000).

## Einmal einrichten (ca. 5 Minuten, ohne Programme auf dem PC)

1. Im [Cloudflare-Dashboard](https://dash.cloudflare.com) links **Workers & Pages** öffnen und auf **Erstellen** klicken.
2. **Repository importieren** wählen, GitHub verbinden und das Repo **`claude`** auswählen.
3. Einstellungen:
   - **Projektname:** `punkte-helden-app` (muss genau so heißen)
   - **Build-Befehl:** `npm run build`
   - **Deploy-Befehl:** `npx wrangler deploy`
   - Unter **Erweitert → Branch** den Branch mit dieser Datei wählen
4. **Erstellen und bereitstellen**. Nach 1–2 Minuten ist die App online unter
   `https://punkte-helden-app.<dein-name>.workers.dev`

Danach wird jede neue Version auf dem Branch automatisch gebaut und veröffentlicht.

Die D1-Datenbank `punkteliste` legt Wrangler beim ersten Deploy automatisch im eigenen Konto an.

### Alternative: vom eigenen PC aus

```bash
npm install
npx wrangler login
npm run deploy:cloudflare
```

## Benutzen

| Gerät | Adresse |
|---|---|
| Handy / Tablet | `https://punkte-helden-app.<dein-name>.workers.dev` → im Browser „Zum Home-Bildschirm“ |
| Übersichts-Monitor | `…workers.dev/monitor` (ohne Anmeldung) |
| Eltern-Bereich | `…workers.dev/#/eltern` |

Unter ⚙️ Eltern-Bereich → „Geräte verbinden“ steht der Sync-Status.

## Punkte aus der Claude-Version mitnehmen

Das erste Gerät, das die neue Adresse öffnet, legt die Startdaten an. Damit Eliah und Levi ihre bisherigen Punkte behalten:

1. In der Claude-Version: Eltern-Bereich → **Backup** → JSON herunterladen.
2. In der Cloudflare-Version: Eltern-Bereich → **Backup** → diese Datei importieren.

## Anmeldung

- **Übersichts-Monitor:** `https://punkte-helden-app.d7h95dp55d.workers.dev/monitor` – ohne Anmeldung, nur anzeigen.
- **Alles andere** (Punkte eintragen, Eltern-Bereich): Familien-Passwort. Jedes Gerät bleibt danach ein Jahr angemeldet.
- Das Passwort ist fest im Worker eingestellt, nur als Hash (`PASSWORD_HASH` in `worker/index.js`, dort steht auch, wie man einen neuen erzeugt). Ein neuer Hash meldet alle Geräte ab.
- Gerät abmelden: Eltern-Bereich → „Geräte verbinden“.
- Ohne Anmeldung nimmt der Server keine Änderungen an.

## Stundenplan & Schulkalender

- **Eigene Seite `…workers.dev/stundenplan`:** Stundenplan im Vollbild (z. B. für den Monitor), nur mit Familien-Passwort.
- **📅 Stundenplan** auf der Startseite: heutiger bzw. nächster Schultag, ganze Woche, kommende Termine.
- **Datenschutz:** Stundenpläne, Änderungen und Termine gibt der Server nur angemeldeten Geräten. Der öffentliche `/monitor` zeigt deshalb nur Punkte; ist das Monitor-Gerät angemeldet, wechselt er zusätzlich zum Stundenplan. Die Startpläne von den Fotos stehen im Worker (`DEFAULT_TIMETABLES`) und werden beim ersten angemeldeten Abruf einmal in die Datenbank gelegt.
- **Monitor (angemeldet):** zeigt Punkte und Stundenplan abwechselnd (Eltern-Bereich → ⚙️ Einstellungen: abwechselnd, nur Punkte oder nur Stundenplan, Wechselzeit). Oben rechts ⭐/📅 tippen hält eine Ansicht 5 Minuten. Nach Schulschluss springt der Plan auf den nächsten Schultag.
- **Bearbeiten:** Eltern-Bereich → 📅 Stundenplan. Fächer und Lehrer pro Tag, Zeiten, einmalige Änderungen (Ausfall, Vertretung, Hinweis, ganzer Tag frei).
- **Schulkalender:** Der Worker holt alle 2 Stunden die ICS-Kalender aus der Elternnachricht-App (Links im Eltern-Bereich änderbar, Startwerte in `worker/index.js` → `DEFAULT_ICS`). Ferien und Feiertage gelten als schulfrei, andere Termine stehen unter „Demnächst“. Die Links verlassen den Server nie; `/api/kalender` liefert nur die Termine und nur an angemeldete Geräte.

## Technik

- `worker/index.js`: Worker mit `/api/ping`, `/api/sync?since=<rev>` und `/api/batch`. Alles andere kommt aus `dist/`.
- `src/data/cloudflareRepo.ts`: Speicher-Schicht der App. Änderungen erscheinen sofort, gehen in eine Warteschlange (localStorage) und werden hochgeladen. Danach holt jedes Gerät alle 2,5 s nur die geänderten Einträge (im Hintergrund alle 20 s).
- Die App erkennt den Worker automatisch über `/api/ping`. Claude-Artifact, Firebase und „Nur dieses Gerät“ funktionieren weiter wie bisher.
