// Mounts the door back from the old frame in its own root (review S2-27) — see OldFrameDoor.tsx.
import { createRoot } from 'react-dom/client';
import { OldFrameDoor } from './OldFrameDoor';

/** Mount the door in its own root, outside the old screens' tree. */
export function mountDoor(): void {
  const el = document.createElement('div');
  el.id = 'frame-door-root';
  document.body.appendChild(el);
  createRoot(el).render(<OldFrameDoor />);
}
