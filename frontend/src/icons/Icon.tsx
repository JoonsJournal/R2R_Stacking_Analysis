// v0.7.0 G1 (docs/v070/V070_03): one 24 × 24 drawing per icon (src/icons/icons.json = docs/v070/mockup/icons.json, 시안 3판),
// drawn at 12 · 14 · 16 · 20 · 24 · 32 · 48 px with a stroke width that keeps the seen weight alike. No colour inside a
// drawing: lines follow the text colour (currentColor); class a / af / aw follow the analysis unit (--d, --d-w2 from the
// nearest data-dom), f = a text-colour fill. Names: plain words for basic actions, a-* analysis, o-* objects.
import icons from './icons.json';
import './icon.css';

export type IconName = keyof typeof icons;
export type IconSize = 12 | 14 | 16 | 20 | 24 | 32 | 48;

export const ICON_NAMES = Object.keys(icons) as IconName[];

export function Icon({ name, size = 16, className, title }: { name: IconName; size?: IconSize; className?: string; title?: string }) {
  const ic = icons[name];
  if (!ic) return null;
  return (
    <svg className={`ic ic${size}${className ? ` ${className}` : ''}`} viewBox={ic.viewBox} width={size} height={size} data-icon={name}
      aria-hidden={title ? undefined : true} role={title ? 'img' : undefined} aria-label={title}
      dangerouslySetInnerHTML={{ __html: ic.body }} />
  );
}
