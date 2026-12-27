'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  Award,
  LogOut,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth, useUser } from '@/hooks/use-auth';
import { useVerificationQueue } from '@/hooks/use-achievements';
import { useConnectionRequestCounts } from '@/hooks/use-connections';
import { cn } from '@/lib/utils';
import { Wordmark, CedarMark } from '@/components/brand';
import { ThemeToggle } from '@/components/theme-toggle';
import { NotificationsMenu } from '@/components/notifications-menu';
import { ResearcherAvatar } from '@/components/researcher-avatar';
import { fileUrl } from '@/lib/upload';
import { isActivePath, primaryNav } from '@/components/nav-items';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useUser({ redirectOnUnauthenticated: false });
  const { isOrgAdmin, counts } = useVerificationQueue();
  // Requests waiting for me: the badge on the avatar and the menu item
  const waiting = useConnectionRequestCounts(!!user)?.received ?? 0;
  const { logout } = useAuth();
  const searchRef = useRef<HTMLInputElement>(null);
  const displayName = user?.name || user?.email.split('@')[0] || 'Account';

  // ⌘K / Ctrl+K focuses search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onSearch = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const q = new FormData(e.currentTarget).get('q')?.toString().trim();
    if (q) router.push(`/search?q=${encodeURIComponent(q)}`);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 md:h-16 md:gap-4 md:px-6 lg:gap-6">
        <Link href="/home" aria-label="CedarScholar home" className="shrink-0">
          <Wordmark className="hidden lg:flex" />
          <CedarMark className="lg:hidden" />
        </Link>

        <nav aria-label="Main" className="hidden md:block">
          <ul className="flex items-center gap-1">
            {primaryNav.map((item) => {
              const active = isActivePath(pathname, item.url);
              return (
                <li key={item.url}>
                  <Link
                    href={item.url}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'rounded-full px-2.5 py-1.5 text-sm font-medium transition-colors lg:px-3.5',
                      active
                        ? 'bg-foreground text-background'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                  >
                    {item.title}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <form
          onSubmit={onSearch}
          role="search"
          className="relative ml-auto w-full max-w-xs"
        >
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <label htmlFor="site-search" className="sr-only">
            Search papers and people
          </label>
          <input
            ref={searchRef}
            id="site-search"
            name="q"
            placeholder="Search papers and people"
            className="h-9 w-full rounded-full border border-border bg-card pr-12 pl-10 text-sm outline-none placeholder:text-muted-foreground focus:border-cedar-500 focus:ring-4 focus:ring-cedar-500/15"
          />
          <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded-md border border-border px-1.5 font-mono text-[10px] text-muted-foreground sm:block">
            ⌘K
          </kbd>
        </form>

        <div className="flex shrink-0 items-center gap-1">
          <ThemeToggle />
          <NotificationsMenu />
          {/* Not modal: the menu leaves the page behind it alone */}
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger
              className="relative rounded-full outline-none focus-visible:ring-2 focus-visible:ring-cedar-500"
              aria-label={
                waiting
                  ? `Account menu, ${waiting} connection ${waiting === 1 ? 'request' : 'requests'} waiting`
                  : 'Account menu'
              }
            >
              <ResearcherAvatar
                name={displayName}
                src={fileUrl(user?.avatarUrl)}
                size="sm"
              />
              {waiting > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-cedar-700 ring-2 ring-background"
                />
              )}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60 rounded-2xl p-1.5">
              <DropdownMenuLabel className="font-normal">
                <p className="truncate text-sm font-semibold">{displayName}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {user?.email}
                </p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild className="rounded-lg">
                <Link href="/connections">
                  <Users className="h-4 w-4" />
                  Connections
                  {waiting ? (
                    <span className="ml-auto rounded-full bg-cedar-50 px-1.5 text-xs font-semibold text-cedar-800 tabular-nums">
                      {waiting}
                    </span>
                  ) : null}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild className="rounded-lg">
                <Link href="/achievements">
                  <Award className="h-4 w-4" />
                  My ledger
                </Link>
              </DropdownMenuItem>
              {isOrgAdmin && (
                <DropdownMenuItem asChild className="rounded-lg">
                  <Link href="/verification">
                    <ShieldCheck className="h-4 w-4" />
                    Verification queue
                    {counts?.pending ? (
                      <span className="ml-auto rounded-full bg-cedar-50 px-1.5 text-xs font-semibold text-cedar-800 tabular-nums">
                        {counts.pending}
                      </span>
                    ) : null}
                  </Link>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem asChild className="rounded-lg">
                <Link href="/settings">
                  <Settings className="h-4 w-4" />
                  Settings
                </Link>
              </DropdownMenuItem>
              {user?.isPlatformAdmin && (
                <DropdownMenuItem asChild className="rounded-lg">
                  <Link href="/organizations">
                    <Shield className="h-4 w-4" />
                    Platform admin
                  </Link>
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => logout()}
                className="rounded-lg text-error focus:bg-error-light focus:text-error"
              >
                <LogOut className="h-4 w-4 text-error" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
