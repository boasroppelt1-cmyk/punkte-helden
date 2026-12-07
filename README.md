# ⭐ Punkte-Helden

Eine bunte Punkte-App (PWA) für Eliah und Levi. Die beiden sammeln Punkte für Lernen und Haushalt, schalten Meilensteine und Abzeichen frei und sehen alles live auf dem Übersichts-Monitor.

## Funktionen

| Bereich | Was drin ist |
|---|---|
| **Kinder** | Profil wählen, große Aufgaben-Kacheln mit Emoji, Punktestand zählt animiert hoch, Fortschrittsring zum nächsten Meilenstein, 🔥-Streak |
| **Effekte** | Konfetti und Sterne, große „+3“-Plopp-Zahl, Sounds (synthetisiert, im Eltern-Bereich abschaltbar) |
| **Meilensteine** | Alle 12 Punkte gibt es eine Vollbild-Feier mit Feuerwerk und Medaille. Stufen: Bronze → Silber → Gold → Platin → Smaragd → Saphir → Rubin → Diamant → Meister → Legende (je I–III) |
| **Abzeichen** | 17 Stück, z. B. Erste gute Note, Einser-Kind, Haushalts-Held (10× Haushalt), 3/5/7/14 Tage in Folge, Power-Tag, Allrounder |
| **Trophäenschrank** | Pro Kind: alle Medaillen und Abzeichen. Gesperrte Abzeichen zeigen einen Fortschrittsbalken |
| **Statistik** | Tage/Wochen/Monate als animierte, gestapelte Team-Balken, Donut Lernen/Haushalt/Bonus, Verlauf |
| **Team-Gedanke** | „Zusammen habt ihr diese Woche 30 Punkte!“ statt Rangliste |
| **Eltern (PIN)** | Einträge bestätigen oder ablehnen, Bonuspunkte vergeben, Aufgaben anlegen/ändern/löschen/sortieren, Kinder (Name, Farbe, Avatar), Verlauf mit Rückgängig, Einstellungen, Backup (JSON/CSV) |
| **Übersichts-Monitor** | Vollbild, beide Kinder, schwebende Sterne, pulsierende Ringe, letzte Abzeichen, Uhr. Live-Effekte, Wake Lock, abends automatisch dunkel |

**Eltern-PIN:** Sie ist nur als Hash in `src/data/defaults.ts` gespeichert und lässt sich im Eltern-Bereich unter ⚙️ Einstellungen ändern.

### Punkte-Katalog (Startwerte, im Eltern-Bereich änderbar)

| Aufgabe | Punkte |
|---|---|
| 📚 30 Min. lernen | 2 |
| 🥇 Note 1 Hauptfach | 12 |
| 🥈 Note 2 Hauptfach | 6 |
| 🥉 Note 3 Hauptfach | 3 |
| ⭐ Note 1 Nebenfach | 6 |
| ✨ Note 2 Nebenfach | 4 |
| 🍽️ Spülmaschine ausräumen | 1 |
| 🪜 Treppe putzen (eigenes Icon) | 1 |
| 🗑️ Müll rausbringen | 1 |
| 🧸 Kinderzimmer aufräumen | 1 |
| 🚛 Mülltonne raus oder rein | 1 |
| 🍂 Fegen / Laub wegmachen | 1 |
| Staubsaugen (eigenes Icon) | 1 |
| 🧽 10 Min. putzen (je 10 Minuten) | 1 |

---

## Architektur

```
React 18 + TypeScript + Vite
├─ Framer Motion        → Ringe, Plopp-Zahlen, Overlays, Diagramme
├─ canvas-confetti      → Konfetti, Sterne, Feuerwerk
├─ WebAudio             → Sounds ohne Audiodateien
├─ vite-plugin-pwa      → Manifest, Service Worker (offline), App-Icons
└─ Speicher-Schicht (src/data/repo.ts)
     ├─ LocalRepo     → localStorage + BroadcastChannel (Standard, ohne Konto)
     └─ FirebaseRepo  → Firestore mit Offline-Cache, Echtzeit-Listener (optional)
```

- **Nur Einträge werden gespeichert.** Punktestand, Meilensteine, Abzeichen und Statistik werden immer daraus berechnet (`src/logic/points.ts`). Ein „Rückgängig“ korrigiert deshalb automatisch alles.
- **Eine Feier-Logik für alle Geräte** (`src/components/Celebrations.tsx`): Jedes Gerät bemerkt neu bestätigte Einträge, egal woher sie kommen, und spielt Plopp, Meilenstein- und Abzeichen-Feier ab. So feiert der Übersichts-Monitor sofort mit, wenn auf dem Handy ein Punkt eingetragen oder bestätigt wird.
- **Hash-Routing** (`#/kind/elia`, `#/monitor`, `#/eltern`) und relative Pfade. Dadurch läuft die App ohne Server-Konfiguration auf GitHub Pages.

### Speicher-Modi

0. **Als Claude-Artifact (aktuell genutzt).** Die App läuft im Browser über claude.ai und nutzt den eingebauten Claude-Datenspeicher (`src/data/claudeDbRepo.ts`). Es braucht kein Hosting und kein Firebase. Alle Geräte, die mit dem Claude-Konto angemeldet sind, sehen die Punkte live. Direktlinks: `…#monitor`, `…#eltern`, `…#kind-elia`.

0b. **Cloudflare Worker + D1.** Eigene Adresse, Echtzeit-Sync über die D1-Datenbank, offline weiter nutzbar. Einrichtung in [ANLEITUNG-CLOUDFLARE.md](ANLEITUNG-CLOUDFLARE.md).

1. **Nur dieses Gerät (Start).** Funktioniert sofort. Tabs und Fenster auf *demselben* Gerät synchronisieren live.
2. **Firebase (empfohlen für Handy + Monitor).** Kostenloser Spark-Tarif. Echtzeit über alle Geräte, offline weiter nutzbar, synchronisiert danach automatisch.

---

## Installation

### 1. Veröffentlichen

**Empfohlen: Firebase Hosting.** Die komplette Schritt-für-Schritt-Anleitung steht in [ANLEITUNG-FIREBASE.md](ANLEITUNG-FIREBASE.md). Kurz: Projekt anlegen, dann `npm install`, `npm run firebase:login`, `npm run firebase:projekt` und `npm run deploy`.

**Alternative: GitHub Pages**

1. Auf GitHub im Repo: **Settings → Pages → Source: „GitHub Actions“** wählen.
2. Diesen Branch nach `main` mergen. Die Action `.github/workflows/deploy.yml` baut und veröffentlicht dann automatisch.
3. Die App liegt danach unter `https://<dein-github-name>.github.io/<repo-name>/`.

> Hinweis: GitHub Pages ist für private Repos nur mit einem bezahlten GitHub-Plan verfügbar. Dann einfach Firebase Hosting nehmen (siehe oben).

### 2. Auf Handy/Tablet installieren (Homescreen-Icon)

- **iPhone/iPad (Safari):** Seite öffnen → Teilen-Symbol □↑ → **„Zum Home-Bildschirm“**.
- **Android (Chrome):** Seite öffnen → Menü ⋮ → **„App installieren“** bzw. „Zum Startbildschirm hinzufügen“.

Danach startet die App im Vollbild wie eine normale App und funktioniert auch offline.

### 3. Geräte verbinden (Firebase, einmalig ca. 10 Minuten)

1. <https://console.firebase.google.com> → **Projekt hinzufügen** (Google Analytics kann aus bleiben).
2. **Build → Authentication → Jetzt starten → Anmeldemethode „Anonym“ aktivieren.**
3. **Build → Firestore Database → Datenbank erstellen** (Standort `europe-west3` Frankfurt, Produktionsmodus).
4. Unter **Firestore → Regeln** den Inhalt aus [`firestore.rules`](firestore.rules) einfügen → **Veröffentlichen**.
5. **Projekteinstellungen ⚙️ → Allgemein → „Meine Apps“ → Web-App `</>` hinzufügen.** Den angezeigten Block `const firebaseConfig = { … }` kopieren.
6. In der App: **🔒 Eltern → ⚙️ Einstellungen → ☁️ Geräte verbinden.** Die Konfiguration einfügen, einen **Familien-Code** ausdenken (lang, z. B. `sonne-elia-levi-2026-xyz`) → **Verbinden**.
   Das erste Gerät lädt dabei seine bisherigen Daten hoch.
7. Auf **jedem weiteren Gerät** (Handys, Monitor) Schritt 6 mit **derselben Konfiguration und demselben Familien-Code** wiederholen.

Der Status oben zeigt danach „☁️ Synchron“. Ohne Internet steht dort „📴 Offline“; Einträge werden dann später automatisch übertragen.

> Sicherheit: Die Firebase-Konfiguration ist kein Geheimnis. Wer Zugriff hat, regelt der Familien-Code zusammen mit den Regeln. Die PIN schützt nur vor neugierigen Kinderfingern, sie ist kein Passwortschutz.

### 4. Übersichts-Monitor starten

1. Auf dem Monitor-Gerät (Tablet, alter Laptop, Fire-TV-Browser, Raspberry Pi …) die App öffnen und **📺 Übersichts-Monitor** wählen. Direkter Link: `…/#/monitor`.
2. Der Monitor startet sofort, der Bildschirm bleibt dank Wake Lock an. Bei der ersten Berührung schaltet er auf Vollbild und gibt den Ton frei (das verlangen die Browser).
3. Tipps:
   - **Tablet:** Die App vorher installieren (Homescreen) und Auto-Sperre aufs Maximum stellen. iOS unterstützt Wake Lock ab iOS 16.4 in installierten Web-Apps. Sonst unter Einstellungen → Anzeige → Automatische Sperre → „Nie“.
   - **Android:** „Bildschirmfixierung“ verwenden, damit die App vorne bleibt.
   - **Raspberry Pi / PC:** `chromium --kiosk "https://<…>/#/monitor"` im Autostart.
   - **Dunkelmodus** im Eltern-Bereich: automatisch (Standard 19–7 Uhr), immer hell oder immer dunkel.
   - Mauszeiger und Buttons blenden sich nach 4 Sekunden aus.

### 5. Backup

Unter **Eltern → ⚙️ Einstellungen → 💾 Backup**:
- **JSON** enthält alles und lässt sich mit „Backup laden“ wiederherstellen.
- **CSV** enthält alle Einträge zum Anschauen in Excel/Numbers.

---

## Entwicklung

```bash
npm install
npm run dev       # http://localhost:5173 (auch im WLAN erreichbar)
npm run build     # Produktions-Build in dist/
npm run preview   # Build lokal testen
npm run icons     # App-Icons aus public/icons/icon.svg neu erzeugen (benötigt Playwright)
```

`npm run deploy` baut die App und veröffentlicht sie auf Firebase Hosting, zusammen mit den Firestore-Regeln (`firebase.json`).

### Ordner

```
src/
  data/        Datenmodell, Startwerte, Local-/Firebase-Speicher, Backup
  logic/       Punkte, Meilenstein-Stufen, Abzeichen, Statistik
  fx/          Konfetti und Sounds
  components/  Ring, Hochzähler, Medaillen, Diagramme, PIN-Pad, Feier-Overlays
  screens/     Start, Kind, Übersichts-Monitor, Eltern
```
