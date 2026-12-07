# Punkte-Helden auf Firebase veröffentlichen

Einmalig ca. 20 Minuten. Danach hat die App eine feste Adresse wie
`https://punkte-helden-123.web.app`. Sie lässt sich auf allen Handys und Tablets installieren, und alle Geräte synchronisieren live.

Du brauchst: einen Computer (Windows oder Mac) und ein Google-Konto.

---

## Teil A – Firebase-Projekt anlegen (im Browser)

1. <https://console.firebase.google.com> öffnen → **„Projekt erstellen“**.
   Name z. B. `punkte-helden`. Google Analytics kannst du **ausschalten**.
2. **Anonyme Anmeldung einschalten:**
   Links **Build → Authentication → „Jetzt starten“** → Reiter **Anmeldemethode** → **Anonym** → aktivieren → Speichern.
3. **Datenbank anlegen:**
   Links **Build → Firestore Database → „Datenbank erstellen“** → Standort **`europe-west3 (Frankfurt)`** → **Produktionsmodus** → Erstellen.
   (Die Regeln musst du nicht von Hand eintragen, das erledigt Teil C automatisch.)
4. **Web-App registrieren:**
   Oben links ⚙️ → **Projekteinstellungen** → unten bei „Meine Apps“ auf **`</>`** (Web) klicken → Spitzname `Punkte-Helden` → **„Firebase Hosting ebenfalls einrichten“ NICHT anhaken** → App registrieren.
   Den angezeigten Block **`const firebaseConfig = { … };` kopieren** und z. B. in eine Notiz einfügen. Du brauchst ihn in Teil D.
   (Du findest ihn später jederzeit wieder unter Projekteinstellungen.)

Der kostenlose **Spark-Tarif** reicht. Es ist keine Kreditkarte nötig.

---

## Teil B – Computer vorbereiten (einmalig)

1. **Node.js installieren:** <https://nodejs.org> → Version **„LTS“** herunterladen und installieren (einfach immer „Weiter“).
2. **Code herunterladen:** Auf GitHub im Repository den Branch `claude/charming-lamport-1z9mpa` auswählen (oder `main`, falls schon gemergt) → grüner Knopf **„Code“ → „Download ZIP“** → ZIP entpacken, z. B. auf den Schreibtisch.
3. **Terminal im Ordner öffnen:**
   - **Windows:** Den entpackten Ordner öffnen, in die Adresszeile oben `cmd` tippen und Enter drücken.
   - **Mac:** Rechtsklick auf den Ordner → **„Neues Terminal beim Ordner“** (oder Terminal öffnen, `cd ` tippen und den Ordner hineinziehen).

---

## Teil C – Veröffentlichen (Befehle ins Terminal kopieren)

Jeden Befehl einzeln einfügen und mit Enter bestätigen:

```bash
npm install
```
Lädt alles Nötige (1–2 Minuten).

```bash
npm run firebase:login
```
Öffnet den Browser. Mit demselben Google-Konto anmelden und zulassen. Die Frage nach „Gemini“ oder „usage information“ kannst du mit `n` beantworten.

```bash
npm run firebase:projekt
```
Mit den Pfeiltasten dein Projekt (`punkte-helden-…`) wählen, Enter drücken. Bei „What alias…“ einfach `default` eintippen und Enter drücken.

```bash
npm run deploy
```
Baut die App, lädt sie hoch und setzt die Datenbank-Regeln. Am Ende steht:

```
✔  Deploy complete!
Hosting URL: https://punkte-helden-xxxx.web.app
```

**Das ist deine App-Adresse.** 🎉

> **Windows-Fehlermeldung „Ausführung von Skripts ist deaktiviert“?** Du bist in der PowerShell statt in `cmd`. Öffne den Ordner wie in Teil B.3 beschrieben mit `cmd`.

---

## Teil D – Geräte einrichten

Auf **jedem** Gerät (beide Kinder-Handys oder das Familien-Tablet, Eltern-Handy, Übersichts-Monitor):

1. Die Hosting-URL im Browser öffnen (iPhone/iPad: **Safari**, Android: **Chrome**).
2. **Auf den Homescreen legen:**
   - iPhone/iPad: Teilen-Symbol □↑ → **„Zum Home-Bildschirm“**
   - Android: Menü ⋮ → **„App installieren“**
3. App vom Homescreen starten → **🔒 Eltern** → Eltern-PIN eingeben → **⚙️ Einstellungen → ☁️ Geräte verbinden**:
   - den kopierten `firebaseConfig`-Block einfügen
   - einen **Familien-Code** eintragen, auf allen Geräten genau gleich (lang und nicht erratbar, z. B. `sonne-elia-levi-2026-kx7`)
   - **Verbinden**: Der Status springt auf **„☁️ Synchron“**.
4. Auf dem **ersten** Gerät gleich die **PIN ändern** (Einstellungen → PIN ändern). Die neue PIN gilt dann automatisch auf allen Geräten.

Tipp: Schick dir die Konfiguration und den Familien-Code per Nachricht an dich selbst. Dann musst du auf den anderen Geräten nur noch kopieren und einfügen.

---

## Teil E – Übersichts-Monitor

1. Auf dem Monitor-Gerät die App öffnen (am besten vom Homescreen) → **📺 Übersichts-Monitor**.
2. Der Monitor startet sofort, der Bildschirm bleibt an. Bei der ersten Berührung schaltet er auf Vollbild und gibt den Ton frei.
3. Tablet: Auto-Sperre in den Geräteeinstellungen hochsetzen bzw. auf „Nie“ stellen. Android: „Bildschirmfixierung“ verwenden.
   PC/Raspberry Pi: `chromium --kiosk "https://DEINE-URL.web.app/#/monitor"` in den Autostart legen.

Abends (19–7 Uhr) wird der Monitor automatisch dunkel. Das lässt sich unter Eltern → Einstellungen ändern.

---

## Später: Updates einspielen

Neuen Code herunterladen (wie Teil B.2), Terminal im Ordner öffnen und ausführen:

```bash
npm install
npm run firebase:projekt
npm run deploy
```

Den Login musst du **nicht** wiederholen. Die Projektauswahl brauchst du nur, weil der neue Ordner sie noch nicht kennt. Installierte Apps holen sich die neue Version beim nächsten Öffnen automatisch. Die Punkte bleiben in der Datenbank erhalten.

---

## Variante ohne Computer: nur mit iPhone/iPad (Google Cloud Shell)

Statt Teil B und C geht alles im Browser über die **Cloud Shell**: in der Firebase-Konsole oben rechts das Symbol `>_`. Node.js und git sind dort schon installiert.

Voraussetzung: Das GitHub-Repository muss **öffentlich** sein, damit die Cloud Shell den Code laden kann. Es enthält keine Passwörter oder Schlüssel. Du kannst es nach dem Veröffentlichen wieder auf privat stellen:
GitHub → Repository → **Settings** → ganz unten **Danger Zone → Change visibility**.

Die drei Blöcke nacheinander einfügen. Dein Projekt muss `punkte-helden` heißen, sonst den Namen im letzten Block anpassen.

```bash
git clone -b claude/charming-lamport-1z9mpa https://github.com/d7h95dp55d-bit/claude.git punkte && cd punkte && npm install
```

```bash
npx --yes firebase-tools@13 login --no-localhost
```
Den angezeigten Link öffnen, anmelden, den Code kopieren und im Terminal einfügen.

```bash
npm run build && npx --yes firebase-tools@13 deploy --only hosting,firestore:rules --project punkte-helden
```

Für spätere Updates in der Cloud Shell: `cd punkte && git pull && npm install`, danach den letzten Block erneut ausführen.
