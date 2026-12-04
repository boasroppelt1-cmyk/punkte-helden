/**
 * Misst, welcher Teil der Seite wirklich auf dem Bildschirm sichtbar ist.
 * In der Claude-App kann der Rahmen der Seite höher sein als der sichtbare Bereich
 * (z. B. um die Höhe der Kopfzeile). Dann rutscht eine unten fixierte Leiste aus dem Bild.
 * Ein unsichtbares Vollbild-Element + IntersectionObserver ergibt, wie viel oben/unten verdeckt ist.
 * Ergebnis als CSS-Variablen --hidden-top / --hidden-bottom (in px) auf <html>.
 */
export function trackVisibleInsets() {
  if (typeof IntersectionObserver === 'undefined') return;
  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = 'position:fixed;inset:0;pointer-events:none;opacity:0;z-index:-1';
  document.body.appendChild(probe);
  const thresholds = Array.from({ length: 201 }, (_, i) => i / 200);
  let last = '';
  const io = new IntersectionObserver(
    ([e]) => {
      if (!e) return;
      const b = e.boundingClientRect;
      const r = e.intersectionRect;
      if (!e.isIntersecting || r.height <= 0) return;
      // Kleine Werte ignorieren, große begrenzen (Schutz vor Fehlmessungen)
      const clamp = (v: number) => (v < 4 ? 0 : Math.min(Math.round(v), Math.round(b.height * 0.4)));
      const top = clamp(r.top - b.top);
      const bottom = clamp(b.bottom - r.bottom);
      const key = top + '/' + bottom;
      if (key === last) return;
      last = key;
      document.documentElement.style.setProperty('--hidden-top', top + 'px');
      document.documentElement.style.setProperty('--hidden-bottom', bottom + 'px');
    },
    { threshold: thresholds },
  );
  io.observe(probe);
}
