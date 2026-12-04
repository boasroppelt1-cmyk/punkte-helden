import { motion } from 'framer-motion';
import { useId, type ReactNode } from 'react';

interface Props {
  ratio: number; // 0..1
  size?: number;
  stroke?: number;
  color: string;
  color2?: string;
  pulse?: boolean;
  children?: ReactNode;
}

/** Fortschrittsring im Stil der Aktivitätsringe */
export function Ring({ ratio, size = 220, stroke = 22, color, color2, pulse, children }: Props) {
  const id = useId().replace(/:/g, '');
  const r = (size - stroke) / 2;
  const c = size / 2;
  const clamped = Math.max(0.001, Math.min(1, ratio));
  const circ = 2 * Math.PI * r;
  const dash = { strokeDasharray: circ, initial: { strokeDashoffset: circ }, animate: { strokeDashoffset: circ * (1 - clamped) } };
  return (
    <div className={'ring' + (pulse ? ' ring-pulse' : '')} style={{ width: size, height: size, ['--ring-color' as string]: color }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ overflow: 'visible' }}>
        <defs>
          <linearGradient id={'g' + id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={color2 ?? color} />
            <stop offset="100%" stopColor={color} />
          </linearGradient>
          <filter id={'f' + id} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation={stroke / 3} />
          </filter>
        </defs>
        <circle cx={c} cy={c} r={r} fill="none" stroke={color} strokeOpacity={0.16} strokeWidth={stroke} />
        <g transform={`rotate(-90 ${c} ${c})`} opacity={ratio > 0 ? 1 : 0}>
          <motion.circle
            cx={c}
            cy={c}
            r={r}
            fill="none"
            stroke={color}
            strokeOpacity={0.45}
            strokeWidth={stroke}
            strokeLinecap="round"
            filter={`url(#f${id})`}
            strokeDasharray={dash.strokeDasharray}
            initial={dash.initial}
            animate={dash.animate}
            transition={{ type: 'spring', stiffness: 50, damping: 14 }}
          />
          <motion.circle
            cx={c}
            cy={c}
            r={r}
            fill="none"
            stroke={`url(#g${id})`}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={dash.strokeDasharray}
            initial={dash.initial}
            animate={dash.animate}
            transition={{ type: 'spring', stiffness: 50, damping: 14 }}
          />
        </g>
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  );
}
