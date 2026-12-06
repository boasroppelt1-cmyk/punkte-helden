import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './styles.css';
import { unlockAudioOnce } from './fx/sound';
import { inArtifact } from './data/env';
import { trackVisibleInsets } from './ui/visibleInsets';

document.documentElement.lang = 'de'; // für deutsche Silbentrennung
if (!inArtifact && location.pathname === '/login' && 'serviceWorker' in navigator) {
  // Ein alter Service Worker hat die Anmeldeseite durch die App ersetzt: entfernen und neu laden
  navigator.serviceWorker.getRegistrations().then(async (regs) => {
    await Promise.all(regs.map((r) => r.unregister()));
    location.reload();
  });
} else if (!inArtifact && 'serviceWorker' in navigator)
  registerSW({
    immediate: true,
    // Dauerhaft offene Geräte (Übersichts-Monitor) holen neue Versionen von selbst: alle 15 Minuten nachsehen
    onRegisteredSW(_url, reg) {
      if (reg) setInterval(() => reg.update().catch(() => {}), 15 * 60 * 1000);
    },
  });
unlockAudioOnce();
trackVisibleInsets();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
