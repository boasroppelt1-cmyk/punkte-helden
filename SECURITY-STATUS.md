# SECURITY-STATUS

- Geprüfte Regelversion: 1.0 (nur R5 Abhängigkeiten)
- Letzte Prüfung: 2026-12-15
- Ampel: Gelb (Abhängigkeiten sauber, Rest R1–R4, R6–R7 noch nicht geprüft)

## Erledigt
- npm audit: 21 Schwachstellen (1 kritisch, 10 hoch) → 0
- react-router-dom 6 → 7, firebase 10 → 13, vite 5 → 7,
  @vitejs/plugin-react 4 → 5, vite-plugin-pwa 0.21 → 2
- overrides für glob/minimatch (Build-Werkzeug workbox-build)
- Build und Typprüfung erfolgreich; Startseite, Kinderseite, Monitor,
  Stundenplan im Browser getestet, Verhalten unverändert

## Offene Punkte
- Vollprüfung R1–R4, R6–R7 (Worker-API, Login, D1-Zugriffe)

## To-dos für mich
- Pull Request prüfen und mergen; danach Monitor und Kinder-Ansicht kurz testen
