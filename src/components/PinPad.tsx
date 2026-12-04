import { motion, useAnimationControls } from 'framer-motion';
import { useState } from 'react';
import { sha256 } from '../data/store';

export function PinPad({ hash, onOk, title = 'Eltern-PIN' }: { hash: string; onOk(): void; title?: string }) {
  const [pin, setPin] = useState('');
  const ctrl = useAnimationControls();
  const press = async (d: string) => {
    const next = (pin + d).slice(0, 8);
    setPin(next);
    if (next.length >= 4 && (await sha256(next)) === hash) {
      onOk();
      return;
    }
    if (next.length >= 8) {
      ctrl.start({ x: [0, -14, 14, -10, 10, 0], transition: { duration: 0.4 } });
      setPin('');
    }
  };
  const check = async () => {
    if ((await sha256(pin)) === hash) onOk();
    else {
      ctrl.start({ x: [0, -14, 14, -10, 10, 0], transition: { duration: 0.4 } });
      setPin('');
    }
  };
  return (
    <div className="pinpad">
      <div className="pin-title">🔒 {title}</div>
      <motion.div className="pin-dots" animate={ctrl}>
        {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
          <span key={i} className={i < pin.length ? 'on' : ''} />
        ))}
      </motion.div>
      <div className="pin-keys">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} onClick={() => press(d)}>
            {d}
          </button>
        ))}
        <button className="muted" onClick={() => setPin('')}>
          ✕
        </button>
        <button onClick={() => press('0')}>0</button>
        <button className="muted" onClick={check}>
          ✓
        </button>
      </div>
    </div>
  );
}
