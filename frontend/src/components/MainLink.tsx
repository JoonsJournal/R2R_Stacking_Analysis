// RC6 7.1: the main window takes the separate windows' "go to …" and "follow …" asks (lib/mainLink).
import { useEffect } from 'react';
import { useAppNav } from '../lib/nav';
import { startMainLink } from '../lib/mainLink';

export function MainLink() {
  const nav = useAppNav();
  useEffect(() => startMainLink((href, replace) => nav(href, replace ? { replace } : undefined)), [nav]);
  return null;
}
