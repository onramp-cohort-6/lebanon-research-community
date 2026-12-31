import type { LucideIcon } from 'lucide-react';
import {
  FileText,
  Home,
  Library,
  LibraryBig,
  Newspaper,
  Users,
} from 'lucide-react';

export interface NavItem {
  title: string;
  url: string;
  icon: LucideIcon;
}

export const primaryNav: NavItem[] = [
  { title: 'Home', url: '/home', icon: Home },
  { title: 'Feed', url: '/feed', icon: Newspaper },
  { title: 'Papers', url: '/papers', icon: FileText },
  { title: 'Clubs', url: '/clubs', icon: LibraryBig },
  { title: 'Community', url: '/community', icon: Users },
  { title: 'Library', url: '/library', icon: Library },
];

export function isActivePath(pathname: string, url: string) {
  if (url === '/library')
    return pathname.startsWith('/library') || pathname.startsWith('/w/');
  if (url === '/feed')
    return pathname.startsWith('/feed') || pathname.startsWith('/posts/');
  return pathname === url || pathname.startsWith(`${url}/`);
}
