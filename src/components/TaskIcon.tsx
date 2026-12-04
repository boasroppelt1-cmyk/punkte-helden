import type { ReactNode } from 'react';

/**
 * Eigene, gezeichnete Aufgaben-Icons. In den Daten stehen sie als "icon:<name>"
 * im Feld `emoji`; alles andere wird als normales Emoji angezeigt.
 */

// Offene Holztreppe mit schwarzem Stahlträger und schwarzem Geländer (nach Foto)
const treads = [0, 1, 2, 3].map((i) => ({ x: 4 + i * 17, y: 84 - i * 16 }));
const railY = (x: number) => 64 - (x - 4) * (16 / 17);

const Treppe = (
  <>
    {/* Stahlträger (Zickzack unter den Stufen) */}
    <path
      d={'M20 100 ' + treads.map((t) => `L${t.x + 16} ${t.y + 13} L${t.x + 34} ${t.y + 13}`).join(' ')}
      fill="none"
      stroke="#2b2f36"
      strokeWidth="7"
      strokeLinejoin="round"
    />
    {/* Holzstufen: Oberseite hell, Kante dunkler */}
    {treads.map((t, i) => (
      <g key={i}>
        <rect x={t.x} y={t.y - 6} width="38" height="11" rx="3" fill="#e39a52" />
        <rect x={t.x} y={t.y + 3} width="38" height="8" rx="2.5" fill="#a85d22" />
        <rect x={t.x + 4} y={t.y - 4} width="22" height="2.5" rx="1.2" fill="#f8cf9f" opacity=".85" />
      </g>
    ))}
    {/* Geländerstäbe */}
    {treads.flatMap((t, i) =>
      [6, 15].map((dx) => (
        <line key={i + '-' + dx} x1={t.x + dx} y1={t.y - 6} x2={t.x + dx} y2={railY(t.x + dx) + 2} stroke="#1f2329" strokeWidth="3.4" strokeLinecap="round" />
      )),
    )}
    {/* Handlauf mit Schwung unten */}
    <path d={`M6 84 C0 78 0 66 8 ${railY(8)} L84 ${railY(84)}`} fill="none" stroke="#1f2329" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d={`M5 72 C5 68 6 66 9 ${railY(9) + 1}`} fill="none" stroke="#6b7280" strokeWidth="1.5" strokeLinecap="round" opacity=".7" />
  </>
);

// Bodenstaubsauger
const Staubsauger = (
  <>
    <path d="M58 66 C40 66 34 52 38 40 C42 28 36 20 28 22" fill="none" stroke="#374151" strokeWidth="6" strokeLinecap="round" />
    <line x1="28" y1="22" x2="20" y2="80" stroke="#9ca3af" strokeWidth="6" strokeLinecap="round" />
    <rect x="6" y="78" width="30" height="10" rx="5" fill="#374151" />
    <rect x="9" y="86" width="24" height="3" rx="1.5" fill="#111827" />
    <rect x="50" y="54" width="42" height="30" rx="15" fill="#ef4444" />
    <rect x="56" y="58" width="22" height="7" rx="3.5" fill="#fca5a5" opacity=".8" />
    <circle cx="62" cy="86" r="8" fill="#1f2937" />
    <circle cx="62" cy="86" r="3" fill="#9ca3af" />
    <circle cx="86" cy="86" r="5" fill="#1f2937" />
    <path d="M84 40 l2 -6 l2 6 l6 2 l-6 2 l-2 6 l-2 -6 l-6 -2z" fill="#facc15" />
    <circle cx="74" cy="34" r="2.2" fill="#facc15" />
  </>
);

// Sammelkarten-Booster (allgemeines Folien-Päckchen mit Fußball)
const boosterPath = (() => {
  const top = Array.from({ length: 15 }, (_, i) => `${22 + i * 4} ${i % 2 ? 10 : 14}`);
  const bottom = Array.from({ length: 15 }, (_, i) => `${78 - i * 4} ${i % 2 ? 90 : 86}`);
  return 'M' + top.join(' L') + ' L' + bottom.join(' L') + ' Z';
})();
const Booster = (
  <>
    <defs>
      <linearGradient id="bstFoil" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#ffffff" />
        <stop offset=".45" stopColor="#d7dde6" />
        <stop offset=".7" stopColor="#f4f6f9" />
        <stop offset="1" stopColor="#b9c2cf" />
      </linearGradient>
      <linearGradient id="bstGold" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#fff1a8" />
        <stop offset=".5" stopColor="#f5b70a" />
        <stop offset="1" stopColor="#ffe27a" />
      </linearGradient>
    </defs>
    <g transform="rotate(-8 50 50)">
      <path d={boosterPath} fill="url(#bstFoil)" stroke="#9aa5b4" strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="22" y="14" width="56" height="6" fill="#c3cbd6" />
      <rect x="22" y="80" width="56" height="6" fill="#c3cbd6" />
      <path d="M22 70 L78 30 L78 44 L22 84 Z" fill="url(#bstGold)" opacity=".95" />
      <path d="M50 26 l5 10 11 1 -8 8 2 11 -10 -5 -10 5 2 -11 -8 -8 11 -1z" fill="#3b82f6" stroke="#1d4ed8" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="50" cy="62" r="11" fill="#fff" stroke="#1f2937" strokeWidth="2" />
      <path d="M50 56.5 l5 3.6 -1.9 5.9 h-6.2 l-1.9 -5.9z" fill="#1f2937" />
      <path d="M50 51 v5.5 M55 60.1 l5.5 -1.5 M53.1 66 l3.2 4.5 M46.9 66 l-3.2 4.5 M45 60.1 l-5.5 -1.5" stroke="#1f2937" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="28" y="24" width="22" height="3" rx="1.5" fill="#fff" opacity=".9" />
    </g>
    <path d="M84 12 l2 -6 l2 6 l6 2 l-6 2 l-2 6 l-2 -6 l-6 -2z" fill="#facc15" />
    <path d="M12 74 l1.5 -4 l1.5 4 l4 1.5 l-4 1.5 l-1.5 4 l-1.5 -4 l-4 -1.5z" fill="#facc15" />
  </>
);

export const CUSTOM_ICONS: Record<string, { label: string; fallback: string; svg: ReactNode }> = {
  'icon:treppe': { label: 'Treppe', fallback: '🪜', svg: Treppe },
  'icon:staubsauger': { label: 'Staubsauger', fallback: '🧹', svg: Staubsauger },
  'icon:booster': { label: 'Sammelkarten-Booster', fallback: '🃏', svg: Booster },
};

// Eigene hochgeladene Bilder: "img:<id>" → data-URL (wird vom Store gefüllt)
let IMAGES = new Map<string, string>();
export function setIconImages(list: { id: string; data: string }[]) {
  IMAGES = new Map(list.map((i) => [i.id, i.data]));
}
export const isImageIcon = (icon: string) => icon.startsWith('img:');
export const imageSrc = (icon: string) => IMAGES.get(icon.slice(4));

/** Für reine Texte (Toast, CSV): eigenes Icon → passendes Emoji */
export const iconText = (icon: string) => (isImageIcon(icon) ? '🖼️' : CUSTOM_ICONS[icon]?.fallback ?? icon);

export function TaskIcon({ icon }: { icon: string }) {
  if (isImageIcon(icon)) {
    const src = imageSrc(icon);
    return src ? <img className="task-img" src={src} alt="" draggable={false} /> : <span className="task-img task-img-missing">🖼️</span>;
  }
  const c = CUSTOM_ICONS[icon];
  if (!c) return <>{icon}</>;
  return (
    <svg className="task-svg" viewBox="0 0 100 100" role="img" aria-label={c.label}>
      {c.svg}
    </svg>
  );
}
