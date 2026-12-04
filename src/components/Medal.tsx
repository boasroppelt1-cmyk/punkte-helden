import { useId } from 'react';
import type { MilestoneInfo } from '../logic/points';

/** Medaille für einen Meilenstein: Stufenfarbe, Sterne für die Unterstufe */
export function Medal({ m, size = 96, locked = false }: { m: MilestoneInfo; size?: number; locked?: boolean }) {
  const id = useId().replace(/:/g, '');
  const [a, b] = locked ? ['#e5e7eb', '#9ca3af'] : m.tier.colors;
  const stars = Math.min(m.step, 5);
  return (
    <svg width={size} height={size * 1.25} viewBox="0 0 100 125" className={locked ? 'medal locked' : 'medal'} aria-label={m.label}>
      <defs>
        <linearGradient id={'m' + id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={a} />
          <stop offset="100%" stopColor={b} />
        </linearGradient>
        <linearGradient id={'r' + id} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={locked ? '#d1d5db' : '#ef4444'} />
          <stop offset="100%" stopColor={locked ? '#9ca3af' : '#3b82f6'} />
        </linearGradient>
      </defs>
      <path d="M30 0 L50 38 L70 0 L84 0 L60 48 L40 48 L16 0 Z" fill={`url(#r${id})`} />
      <circle cx="50" cy="80" r="40" fill={`url(#m${id})`} stroke={b} strokeWidth="4" />
      <circle cx="50" cy="80" r="31" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="2.5" strokeDasharray="4 4" />
      <text x="50" y="85" textAnchor="middle" fontSize="26" fontWeight="800" fill="#fff" stroke={b} strokeWidth="1" style={{ fontFamily: 'inherit' }}>
        {locked ? '?' : m.level}
      </text>
      {!locked &&
        Array.from({ length: stars }).map((_, i) => {
          const x = 50 + (i - (stars - 1) / 2) * 12;
          return (
            <text key={i} x={x} y="106" textAnchor="middle" fontSize="11">
              ⭐
            </text>
          );
        })}
      <ellipse cx="36" cy="62" rx="10" ry="6" fill="#fff" opacity=".35" transform="rotate(-30 36 62)" />
    </svg>
  );
}

export function BadgeIcon({ emoji, color, size = 84, locked = false }: { emoji: string; color: string; size?: number; locked?: boolean }) {
  return (
    <div
      className={'badge-icon' + (locked ? ' locked' : '')}
      style={{ width: size, height: size, fontSize: size * 0.48, ['--badge-color' as string]: locked ? '#cbd5e1' : color }}
    >
      <span>{locked ? '🔒' : emoji}</span>
    </div>
  );
}
