import { useMemo } from 'react';

/** Dezente, schwebende Sterne/Funken im Hintergrund (reines CSS, sehr sparsam) */
export function FloatingStars({ count = 18, symbols = ['⭐', '✨', '🌟', '💫'] }: { count?: number; symbols?: string[] }) {
  const items = useMemo(
    () =>
      Array.from({ length: count }).map((_, i) => ({
        i,
        s: symbols[i % symbols.length],
        left: Math.random() * 100,
        size: 14 + Math.random() * 26,
        dur: 18 + Math.random() * 22,
        delay: -Math.random() * 40,
        op: 0.25 + Math.random() * 0.4,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [count],
  );
  return (
    <div className="floating-stars" aria-hidden>
      {items.map((it) => (
        <span
          key={it.i}
          style={{ left: it.left + '%', fontSize: it.size, animationDuration: it.dur + 's', animationDelay: it.delay + 's', opacity: it.op }}
        >
          {it.s}
        </span>
      ))}
    </div>
  );
}
