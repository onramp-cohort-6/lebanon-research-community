import type { LucideIcon } from 'lucide-react';
import { Compass, FileText, Library, LibraryBig, Users } from 'lucide-react';

export interface NavItem {
  title: string;
  url: string;
  icon: LucideIcon;
}

export const primaryNav: NavItem[] = [
  { title: 'Feed', url: '/home', icon: Compass },
  { title: 'Papers', url: '/papers', icon: FileText },
  { title: 'Clubs', url: '/clubs', icon: LibraryBig },
  { title: 'Community', url: '/community', icon: Users },
  { title: 'Library', url: '/library', icon: Library },
];

export function isActivePath(pathname: string, url: string) {
  if (url === '/library')
    return pathname.startsWith('/library') || pathname.startsWith('/w/');
  if (url === '/home')
    return pathname === '/home' || pathname.startsWith('/posts/');
  return pathname === url || pathname.startsWith(`${url}/`);
}
