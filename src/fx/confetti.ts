import confetti from 'canvas-confetti';

const reduce = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const PALETTE = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93', '#ff924c'];

/** Kleiner Funkenregen an einer Bildschirmposition (0..1) */
export function burst(x = 0.5, y = 0.5, color?: string, power = 1) {
  if (reduce()) return;
  const colors = color ? [color, '#ffd60a', '#ffffff', ...PALETTE.slice(0, 2)] : PALETTE;
  confetti({ particleCount: Math.round(60 * power), spread: 75, startVelocity: 38 * Math.sqrt(power), origin: { x, y }, colors, scalar: 1.1, ticks: 160, zIndex: 9999 });
  confetti({ particleCount: Math.round(18 * power), spread: 110, startVelocity: 25, origin: { x, y }, colors: ['#ffd60a', '#fff3b0'], shapes: ['star'], scalar: 1.6, ticks: 140, zIndex: 9999 });
}

export function burstFromElement(el: Element | null, color?: string, power = 1) {
  if (!el) return burst(0.5, 0.6, color, power);
  const r = el.getBoundingClientRect();
  burst((r.left + r.width / 2) / window.innerWidth, (r.top + r.height / 2) / window.innerHeight, color, power);
}

/** Große Feier: Feuerwerk von beiden Seiten */
export function fireworks(durationMs = 3500, colors?: string[]) {
  if (reduce()) return;
  const end = Date.now() + durationMs;
  const c = colors ?? PALETTE;
  (function frame() {
    confetti({ particleCount: 6, angle: 60, spread: 70, origin: { x: 0, y: 0.75 }, colors: c, zIndex: 9999, startVelocity: 60 });
    confetti({ particleCount: 6, angle: 120, spread: 70, origin: { x: 1, y: 0.75 }, colors: c, zIndex: 9999, startVelocity: 60 });
    if (Math.random() < 0.15)
      confetti({ particleCount: 70, spread: 360, startVelocity: 30, origin: { x: 0.2 + Math.random() * 0.6, y: 0.2 + Math.random() * 0.3 }, colors: c, shapes: ['star', 'circle'], zIndex: 9999, scalar: 1.3 });
    if (Date.now() < end) requestAnimationFrame(frame);
  })();
}

// ---------- Belohnungs-Effekte nach Stufe ----------
const SILVER = ['#ffffff', '#e5e7eb', '#cbd5e1', '#94a3b8', '#f8fafc'];
const GOLD = ['#fff3b0', '#ffd23f', '#f5b70a', '#e6a817', '#fff8dc', '#ffe066'];

/** Sterne/Münzen fallen von oben über den ganzen Bildschirm */
function rainFromTop(ms: number, colors: string[], shapes: confetti.Shape[], scalar = 1.2, density = 3) {
  const end = Date.now() + ms;
  (function frame() {
    confetti({ particleCount: density, startVelocity: 8, gravity: 0.7, spread: 50, angle: 270, ticks: 260, origin: { x: Math.random(), y: -0.05 }, colors, shapes, scalar, zIndex: 9999 });
    if (Date.now() < end) requestAnimationFrame(frame);
  })();
}

/**
 * Belohnung an der Stelle (x,y in 0..1) – gestaffelt nach Stufe:
 * 1 = Funken, 2 = Silber-Doppelwelle, 3 = Gold-Wellen + Sternregen, 10 = Feuerwerk + Münzregen
 */
export function rewardEffects(tier: 1 | 2 | 3 | 10, x: number, y: number, color: string) {
  if (reduce()) return;
  if (tier === 1) {
    burst(x, y, color, 0.9);
  } else if (tier === 2) {
    burst(x, y, color, 1.1);
    setTimeout(() => confetti({ particleCount: 60, spread: 120, startVelocity: 32, origin: { x, y }, colors: SILVER, shapes: ['star'], scalar: 1.4, zIndex: 9999 }), 280);
    setTimeout(() => confetti({ particleCount: 40, spread: 360, startVelocity: 20, origin: { x: 0.5, y: 0.45 }, colors: SILVER, shapes: ['star', 'circle'], zIndex: 9999 }), 650);
  } else if (tier === 3) {
    burst(x, y, color, 1.3);
    [250, 550].forEach((d, i) =>
      setTimeout(() => confetti({ particleCount: 80, spread: 140, startVelocity: 40 - i * 6, origin: { x, y }, colors: GOLD, shapes: ['star', 'circle'], scalar: 1.4, zIndex: 9999 }), d),
    );
    rainFromTop(1400, GOLD, ['star'], 1.3, 1);
  } else {
    burst(x, y, color, 2);
    fireworks(2600, [...GOLD, color, '#ffffff']);
    // Münz- und Sternregen: luftig, damit die große Zahl sichtbar bleibt
    setTimeout(() => rainFromTop(2400, GOLD, ['circle'], 1.7, 1), 500);
    setTimeout(() => rainFromTop(2000, GOLD, ['star'], 1.4, 1), 900);
  }
}
