import { useRef, useState } from 'react';
import { useStore } from '../data/store';
import { fileToIcon } from '../ui/imageIcon';
import { showMessage } from '../ui/dialog';
import { isImageIcon, TaskIcon } from './TaskIcon';

/**
 * Einheitlicher Icon-Wähler: vorgegebene Icons/Emojis, eigenes Emoji eintippen
 * oder eigenes Bild (Foto/Mediathek) hochladen.
 */
export function IconPicker({ value, options, onPick }: { value: string; options: string[]; onPick(icon: string): void }) {
  const { data, addIcon } = useStore();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // Bereits hochgeladene eigene Bilder ebenfalls anbieten (neueste zuerst)
  const own = [...(data.icons ?? [])].sort((a, b) => b.createdAt - a.createdAt).map((i) => 'img:' + i.id);
  const all = [...own, ...options.filter((o) => !own.includes(o))];

  const upload = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      onPick(addIcon(await fileToIcon(f)));
    } catch (e) {
      showMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="icon-picker">
      <div className="emoji-pick">
        {all.map((e) => (
          <button key={e} className={(value === e ? 'on ' : '') + (isImageIcon(e) ? 'is-img' : '')} onClick={() => onPick(e)}>
            <TaskIcon icon={e} />
          </button>
        ))}
      </div>
      <div className="icon-own">
        <button className="btn" onClick={() => fileRef.current?.click()} disabled={busy}>
          {busy ? '⏳ Bild wird vorbereitet…' : '📷 Eigenes Bild'}
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; upload(f); }} />
        <input
          className="input small icon-type"
          placeholder="Emoji ⌨️"
          value={typed}
          maxLength={8}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && typed.trim()) { onPick(typed.trim()); setTyped(''); } }}
        />
        <button className="btn" disabled={!typed.trim()} onClick={() => { onPick(typed.trim()); setTyped(''); }}>
          Übernehmen
        </button>
      </div>
    </div>
  );
}
