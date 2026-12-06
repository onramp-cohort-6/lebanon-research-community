'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { isActivePath, primaryNav } from '@/components/nav-items';

/** Floating tab bar below the md breakpoint. */
export function MobileNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-3 bottom-3 z-40 md:hidden"
      style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
    >
      <ul className="grid grid-cols-5 rounded-2xl border border-border bg-card/90 p-1 shadow-[0_8px_30px_-12px_rgb(0_0_0/0.35)] backdrop-blur-xl">
        {primaryNav.map((item) => {
          const active = isActivePath(pathname, item.url);
          return (
            <li key={item.url}>
              <Link
                href={item.url}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl text-[10.5px] font-medium transition-colors',
                  active
                    ? 'bg-foreground text-background'
                    : 'text-muted-foreground',
                )}
              >
                <item.icon className="h-5 w-5" />
                {item.title}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
