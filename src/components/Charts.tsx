import { motion } from 'framer-motion';

export interface Series {
  label: string;
  color: string;
  values: number[];
}

/** Gestapelte Balken: jede Farbe ein Kind (bzw. eine Kategorie), oben die gemeinsame Summe */
export function StackedBars({ labels, series, height = 200 }: { labels: string[]; series: Series[]; height?: number }) {
  const totals = labels.map((_, i) => series.reduce((s, x) => s + (x.values[i] ?? 0), 0));
  const max = Math.max(4, ...totals);
  return (
    <div className="bars" style={{ height: height + 48 }}>
      {labels.map((l, i) => (
        <div className="bar-col" key={l + i}>
          <motion.div className="bar-total" initial={{ opacity: 0, y: 10 }} animate={{ opacity: totals[i] ? 1 : 0.35, y: 0 }} transition={{ delay: 0.3 + i * 0.05 }}>
            {totals[i]}
          </motion.div>
          <div className="bar-track" style={{ height }}>
            <div className="bar-stack">
              {series.map((s, si) => {
                const v = s.values[i] ?? 0;
                if (!v) return null;
                return (
                  <motion.div
                    key={s.label}
                    className="bar-seg"
                    title={`${s.label}: ${v}`}
                    style={{ background: s.color }}
                    initial={{ height: 0 }}
                    animate={{ height: (v / max) * height }}
                    transition={{ type: 'spring', stiffness: 90, damping: 14, delay: i * 0.05 + si * 0.08 }}
                  />
                );
              })}
            </div>
          </div>
          <div className="bar-label">{l}</div>
        </div>
      ))}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="legend">
      {items.map((i) => (
        <span key={i.label}>
          <i style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

/** Donut-Diagramm, Segmente wachsen animiert */
export function Donut({ parts, size = 180, center }: { parts: { label: string; value: number; color: string }[]; size?: number; center?: React.ReactNode }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  const stroke = size * 0.16;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.08} strokeWidth={stroke} />
        {total > 0 &&
          parts.map((p, i) => {
            const frac = p.value / total;
            const start = acc;
            acc += frac;
            if (!frac) return null;
            return (
              <motion.circle
                key={p.label}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={p.color}
                strokeWidth={stroke}
                transform={`rotate(${start * 360 - 90} ${size / 2} ${size / 2})`}
                strokeDasharray={circ}
                initial={{ strokeDashoffset: circ }}
                animate={{ strokeDashoffset: circ * (1 - Math.max(0, frac - 0.004)) }}
                transition={{ duration: 0.9, delay: 0.2 + i * 0.25, ease: 'easeOut' }}
              />
            );
          })}
      </svg>
      <div className="donut-center">{center}</div>
    </div>
  );
}
