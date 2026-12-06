import { SiteHeader } from '@/components/site-header';
import { MobileNav } from '@/components/mobile-nav';
import { SiteFooter } from '@/components/site-footer';

export default function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full flex-1 max-w-7xl px-4 pt-6 pb-16 md:px-6 md:pt-8">
        {children}
      </main>
      <SiteFooter />
      <MobileNav />
    </div>
  );
}
