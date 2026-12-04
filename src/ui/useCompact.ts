import { useEffect, useState } from 'react';

/** Schmaler Bildschirm (Handy)? */
export function useCompact(q = '(max-width: 600px)') {
  const [c, setC] = useState(() => window.matchMedia?.(q).matches ?? false);
  useEffect(() => {
    const m = window.matchMedia?.(q);
    if (!m) return;
    const on = () => setC(m.matches);
    m.addEventListener?.('change', on);
    return () => m.removeEventListener?.('change', on);
  }, [q]);
  return c;
}
