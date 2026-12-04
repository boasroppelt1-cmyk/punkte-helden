import { useEffect, useState } from 'react';

/**
 * Zahlenfeld, das man ganz leeren und neu tippen kann.
 * Gültige Zahlen werden sofort übernommen; beim Verlassen wird auf min…max begrenzt
 * (leeres Feld = letzter gültiger Wert).
 */
export function NumberField({ value, min, max, onChange, className = 'input small' }: { value: number; min: number; max: number; onChange: (v: number) => void; className?: string }) {
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(String(value));
  }, [value, focused]);
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
  return (
    <input
      className={className}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={text}
      onFocus={(e) => {
        setFocused(true);
        e.target.select();
      }}
      onChange={(e) => {
        const t = e.target.value.replace(/\D/g, '').slice(0, 3);
        setText(t);
        if (t !== '' && Number(t) >= min && Number(t) <= max) onChange(Number(t));
      }}
      onBlur={() => {
        setFocused(false);
        const v = text === '' ? value : clamp(Number(text));
        setText(String(v));
        if (v !== value) onChange(v);
      }}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}
