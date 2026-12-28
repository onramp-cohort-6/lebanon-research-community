'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Building2,
  FileText,
  Search,
  User,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { SearchSuggestResponse } from '@repo/contracts';
import { useSearchSuggestions } from '@/hooks/use-search-suggestions';
import { cn } from '@/lib/utils';

interface Option {
  key: string;
  href: string;
  label: string;
  detail?: string;
}

function groupsOf(
  found: SearchSuggestResponse,
): { title: string; icon: LucideIcon; options: Option[] }[] {
  return [
    {
      title: 'Papers',
      icon: FileText,
      options: found.papers.map((p) => ({
        key: p.id,
        href: `/papers/${p.id}`,
        label: p.title,
        detail: [p.firstAuthor, p.year].filter(Boolean).join(', '),
      })),
    },
    {
      title: 'People',
      icon: User,
      options: found.people.map((p) => ({
        key: p.id,
        href: `/community/${p.id}`,
        label: p.name,
        detail: p.headline,
      })),
    },
    {
      title: 'Clubs',
      icon: Users,
      options: found.clubs.map((c) => ({
        key: c.id,
        href: `/clubs/${c.slug}`,
        label: c.name,
      })),
    },
    {
      title: 'Institutions',
      icon: Building2,
      options: found.institutions.map((i) => ({
        key: i.id,
        href: `/community?organizationId=${i.id}`,
        label: i.name,
        detail: i.shortName,
      })),
    },
  ].filter((group) => group.options.length > 0);
}

/**
 * The search box of the header: a few matches while typing, everything on
 * Enter. The focus stays in the box; the arrow keys choose a match for Enter to
 * open. The mouse only opens one by a click: it may rest over the list by chance.
 */
export function SiteSearch() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const { found, isCurrent } = useSearchSuggestions(text);
  const groups = found ? groupsOf(found) : [];
  const options = groups.flatMap((group) => group.options);
  // By key, not by place: new matches can arrive while one is chosen
  const active = options.findIndex((option) => option.key === activeKey);
  const shown = open && options.length > 0;

  // ⌘K / Ctrl+K focuses search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // The list scrolls: keep the chosen match in sight
  useEffect(() => {
    if (!activeKey) return;
    document
      .getElementById(`site-search-${activeKey}`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [activeKey]);

  const close = () => {
    setOpen(false);
    setActiveKey(null);
  };
  const go = (href: string) => {
    close();
    router.push(href);
  };
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const chosen = shown ? options[active] : undefined;
    const q = text.trim();
    if (chosen) go(chosen.href);
    else if (q) go(`/search?q=${encodeURIComponent(q)}`);
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' && shown) {
      e.preventDefault();
      close();
    }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && options.length > 0) {
      e.preventDefault();
      setOpen(true);
      if (!isCurrent) return; // still the matches of the text before
      // One more place than there are options: the box itself
      const places = options.length + 1;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      const next = ((active + 1 + step + places) % places) - 1;
      setActiveKey(options[next]?.key ?? null);
    }
  };

  return (
    <form
      onSubmit={onSubmit}
      role="search"
      className="relative ml-auto w-full max-w-xs"
    >
      <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <label htmlFor="site-search" className="sr-only">
        Search papers, people, clubs and institutions
      </label>
      <input
        ref={inputRef}
        id="site-search"
        role="combobox"
        aria-expanded={shown}
        aria-controls="site-search-options"
        aria-autocomplete="list"
        aria-activedescendant={
          shown && active >= 0 ? `site-search-${activeKey}` : undefined
        }
        autoComplete="off"
        maxLength={200}
        placeholder="Search CedarScholar"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setActiveKey(null);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={close}
        onKeyDown={onKeyDown}
        className="h-9 w-full rounded-full border border-border bg-card pr-12 pl-10 text-sm outline-none placeholder:text-muted-foreground focus:border-cedar-500 focus:ring-4 focus:ring-cedar-500/15"
      />
      <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded-md border border-border px-1.5 font-mono text-[10px] text-muted-foreground sm:block">
        ⌘K
      </kbd>
      <div
        id="site-search-options"
        role="listbox"
        aria-label="Matches"
        hidden={!shown}
        // Keeps the focus in the box, so a click is not a blur first
        onMouseDown={(e) => e.preventDefault()}
        className="absolute top-full right-0 mt-2 max-h-[70vh] w-[min(26rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg"
      >
        {groups.map(({ title, icon: Icon, options: items }) => (
          <div key={title} role="group" aria-label={title}>
            <p
              aria-hidden="true"
              className="px-2.5 pt-2 pb-1 text-xs font-semibold text-muted-foreground"
            >
              {title}
            </p>
            {items.map((option) => (
              <div
                key={option.key}
                id={`site-search-${option.key}`}
                role="option"
                aria-selected={option.key === activeKey}
                aria-disabled={!isCurrent}
                onClick={() => isCurrent && go(option.href)}
                className={cn(
                  'flex items-center gap-2.5 rounded-lg px-2.5 py-1.5',
                  // Still the matches of the text before
                  isCurrent ? 'cursor-pointer hover:bg-muted' : 'opacity-60',
                  option.key === activeKey && 'bg-muted',
                )}
              >
                <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">
                    {option.label}
                  </span>
                  {option.detail && (
                    <span className="block truncate text-xs text-muted-foreground">
                      {option.detail}
                    </span>
                  )}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </form>
  );
}
