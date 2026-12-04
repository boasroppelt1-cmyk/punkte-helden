import type { Kid } from '../types';
import { imageSrc, isImageIcon, TaskIcon } from './TaskIcon';

export function Avatar({ kid, size = 72, ring = true }: { kid: Kid; size?: number; ring?: boolean }) {
  const img = isImageIcon(kid.avatar) ? imageSrc(kid.avatar) : undefined;
  return (
    <div
      className="avatar"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.58,
        background: `radial-gradient(circle at 30% 25%, #fff 0%, ${kid.color}55 45%, ${kid.color} 100%)`,
        boxShadow: ring ? `0 0 0 4px #fff, 0 0 0 8px ${kid.color}` : undefined,
      }}
    >
      {img ? <img className="avatar-img" src={img} alt="" draggable={false} /> : <TaskIcon icon={kid.avatar} />}
    </div>
  );
}
