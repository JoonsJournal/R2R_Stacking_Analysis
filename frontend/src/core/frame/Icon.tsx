// Icons: one 24 grid, one stroke (1.5), currentColor (docs/v070/ui/UI_03). A missing icon draws nothing and marks
// itself for the screenshot check.
import { glyphs } from './icons';

export function Icon({ name, size = 20, title }: { name: string; size?: 12 | 16 | 20 | 24 | 32; title?: string }) {
  const g = glyphs.get(name);
  if (!g) return <span className="core-icon core-icon-missing" data-icon={name} style={{ width: size, height: size }} />;
  return (
    <svg className="core-icon" data-icon={name} width={size} height={size} viewBox={g.viewBox} fill="none" stroke="currentColor"
      strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true}
      aria-label={title} dangerouslySetInnerHTML={{ __html: g.body }} />
  );
}
