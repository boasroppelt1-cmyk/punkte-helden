import { animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { useEffect, useRef } from 'react';

/** Zahl, die animiert hochzählt und dabei kurz hüpft */
export function CountUp({ value, className, duration = 1.2 }: { value: number; className?: string; duration?: number }) {
  const mv = useMotionValue(value);
  const rounded = useTransform(mv, (v) => Math.round(v).toLocaleString('de-DE'));
  const prev = useRef(value);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (prev.current === value) return;
    const up = value > prev.current;
    prev.current = value;
    const c = animate(mv, value, { duration, ease: 'easeOut' });
    if (up && ref.current) {
      ref.current.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }],
        { duration: 600, easing: 'cubic-bezier(.3,1.6,.5,1)' },
      );
    }
    return () => c.stop();
  }, [value, mv, duration]);
  return (
    <motion.span ref={ref} className={className} style={{ display: 'inline-block' }}>
      {rounded}
    </motion.span>
  );
}
