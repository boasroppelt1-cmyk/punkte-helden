// Sanfte Synthesizer-Sounds per WebAudio – keine Audiodateien nötig.
// Klangidee: weiche Glockenspiel-/Harfentöne, ruhiges Tempo, leiser warmer Nachhall.
let ctx: AudioContext | null = null;
let out: AudioNode | null = null;
let enabled = true;

export function setSoundEnabled(v: boolean) {
  enabled = v;
}

/** Ausgangskette: Gesamtlautstärke → sanfter Tiefpass → (trocken + leiser Nachhall) */
function ac(): AudioContext | null {
  if (!enabled) return null;
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const master = ctx.createGain();
      master.gain.value = 0.55;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3200;
      lp.Q.value = 0.5;
      // Warmer Nachhall: zwei leise Echos, die schnell verklingen
      const delay = ctx.createDelay(1);
      delay.delayTime.value = 0.19;
      const fb = ctx.createGain();
      fb.gain.value = 0.28;
      const wet = ctx.createGain();
      wet.gain.value = 0.22;
      const damp = ctx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.value = 1800;
      master.connect(lp);
      lp.connect(ctx.destination);
      lp.connect(delay);
      delay.connect(damp).connect(fb).connect(delay);
      damp.connect(wet).connect(ctx.destination);
      out = master;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

// iOS/Chrome: Audio erst nach einer Berührung erlauben
export function unlockAudioOnce() {
  const h = () => {
    ac();
    window.removeEventListener('pointerdown', h);
  };
  window.addEventListener('pointerdown', h);
}

/** Ein weicher Ton: sanftes Anschwellen, langes natürliches Ausklingen */
function tone(freq: number, start: number, dur: number, vol = 0.1, attack = 0.02, type: OscillatorType = 'sine') {
  const c = ac();
  if (!c || !out) return;
  const t0 = c.currentTime + start;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(out);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

/** Glockenspiel-Ton: Grundton + leiser Oberton */
function chime(freq: number, start: number, dur = 0.9, vol = 0.09) {
  tone(freq, start, dur, vol, 0.012);
  tone(freq * 2, start, dur * 0.45, vol * 0.18, 0.012);
  tone(freq * 3, start, dur * 0.25, vol * 0.06, 0.012);
}

/** Warmer, weicher Flächenklang (Akkord), schwillt langsam an */
function pad(freqs: number[], start: number, dur: number, vol = 0.035) {
  freqs.forEach((f) => {
    tone(f, start, dur, vol, Math.min(0.35, dur / 3));
    tone(f * 1.003, start, dur, vol * 0.6, Math.min(0.35, dur / 3)); // leichte Schwebung = wärmer
  });
}

// Töne relativ zu C5; Pentatonik klingt immer harmonisch
const N = (semi: number) => 523.25 * Math.pow(2, semi / 12);
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

/** Sanftes „Pling" – Punkt gutgeschrieben */
export function playPoint() {
  chime(N(12), 0, 0.8, 0.08);
  chime(N(16), 0.14, 1.0, 0.07);
}

/** Leises „Gesendet" – wartet auf Bestätigung */
export function playPending() {
  chime(N(7), 0, 0.7, 0.06);
  chime(N(12), 0.18, 0.9, 0.05);
}

/** Meilenstein: ruhige, warme Akkordfolge mit Glockenmelodie */
export function playFanfare() {
  pad([N(-12), N(-5), N(0), N(4)], 0, 1.6, 0.03); // C-Dur
  pad([N(-7), N(0), N(5), N(9)], 1.2, 1.6, 0.028); // F-Dur
  pad([N(-12), N(-5), N(4), N(7)], 2.4, 2.6, 0.03); // C-Dur
  [0, 4, 7, 12, 9, 12, 16].forEach((s, i) => chime(N(s + 12), 0.15 + i * 0.32, 1.1, 0.07));
}

/** Abzeichen: kleines, glitzerndes Glockenspiel */
export function playBadge() {
  [16, 19, 21, 24].forEach((s, i) => chime(N(s), i * 0.16, 1.0, 0.065));
  pad([N(0), N(7), N(16)], 0.3, 1.6, 0.02);
}

export function playTick() {
  tone(N(24), 0, 0.15, 0.02);
}

// ---------- Belohnungs-Sounds nach Stufe ----------
export type RewardTier = 1 | 2 | 3 | 10;
export const tierOf = (points: number): RewardTier => (points >= 10 ? 10 : points >= 3 ? 3 : points >= 2 ? 2 : 1);

/** Sanfte Belohnung – je mehr Punkte, desto länger und voller, aber immer ruhig */
export function playReward(tier: RewardTier) {
  if (!ac()) return;
  if (tier === 1) {
    chime(N(12), 0, 0.9, 0.085);
    chime(N(16), 0.13, 1.1, 0.075);
  } else if (tier === 2) {
    [7, 12, 16].forEach((s, i) => chime(N(s), i * 0.15, 1.1, 0.08));
    pad([N(0), N(7), N(16)], 0.25, 1.4, 0.018);
  } else if (tier === 3) {
    [0, 4, 7, 12, 16].forEach((s, i) => chime(N(s), i * 0.16, 1.2, 0.075));
    pad([N(-12), N(0), N(4), N(7)], 0.4, 2.0, 0.026);
  } else {
    // Ruhige Harfe aufwärts, dann ein warmer Akkord mit leisem Glitzern
    PENTA.forEach((s, i) => chime(N(s - 5), i * 0.085, 1.2, 0.06));
    pad([N(-12), N(-5), N(0), N(4), N(7)], 0.9, 3.0, 0.03);
    [24, 19, 21, 16].forEach((s, i) => chime(N(s), 1.25 + i * 0.28, 1.4, 0.05));
  }
}
