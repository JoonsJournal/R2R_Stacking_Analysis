// RC6 7.1: the main window takes the separate windows' "go to …" and "follow …" asks (lib/mainLink); every window
// shares the pointer and the view with the others (lib/link, MULTIWINDOW 2).
import { useEffect } from 'react';
import { useAppNav } from '../lib/nav';
import { startLink } from '../lib/link';
import { PointerProbe } from './LinkButtons';
import { startMainLink } from '../lib/mainLink';

export function MainLink() {
  const nav = useAppNav();
  useEffect(() => startMainLink((href, replace) => nav(href, replace ? { replace } : undefined)), [nav]);
  useEffect(() => startLink(), []);
  return <PointerProbe />;
}
