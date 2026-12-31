import Link from 'next/link';
import { Wordmark } from '@/components/brand';

const columns = [
  {
    title: 'Explore',
    links: [
      { label: 'Home', href: '/home' },
      { label: 'Feed', href: '/feed' },
      { label: 'Papers', href: '/papers' },
      { label: 'Clubs and labs', href: '/clubs' },
      { label: 'Researchers', href: '/community' },
    ],
  },
  {
    title: 'Your account',
    links: [
      { label: 'Library', href: '/library' },
      { label: 'Achievement ledger', href: '/achievements' },
      { label: 'Settings', href: '/settings' },
    ],
  },
  {
    title: 'CedarScholar',
    links: [
      { label: 'About', href: '/about' },
      { label: 'Privacy and AI', href: '/privacy' },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-card">
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-x-6 gap-y-8 px-4 pt-12 pb-32 md:grid-cols-[1.4fr_repeat(3,1fr)] md:gap-10 md:px-6 md:pb-12">
        <div className="col-span-2 space-y-3 md:col-span-1">
          <Wordmark />
          <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
            The research community of Lebanon and its diaspora: papers, reading
            clubs and achievements verified by universities.
          </p>
        </div>
        {columns.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h2 className="mb-3 font-sans text-sm font-semibold">
              {col.title}
            </h2>
            <ul className="space-y-2">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    className="text-sm text-muted-foreground hover:text-foreground"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
        <p className="border-t border-border pt-6 text-xs text-muted-foreground col-span-2 md:col-span-4">
          © {new Date().getFullYear()} CedarScholar. Club and lab content is
          private to its members. AI summaries can be wrong; check the cited
          passage.
        </p>
      </div>
    </footer>
  );
}
