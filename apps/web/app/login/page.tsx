'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { ArrowRight, Loader2 } from 'lucide-react';
import { magicLinkRequestSchema, type MagicLinkRequest } from '@repo/contracts';
import { useAuth } from '@/hooks/use-auth';
import { ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Wordmark } from '@/components/brand';
import { PaperCover } from '@/components/paper-cover';
import { AchievementMark } from '@/components/provenance';
import { ThemeToggle } from '@/components/theme-toggle';

/** One example post: what the feed looks like before signing in. */
function SamplePost() {
  return (
    <div
      className="max-w-md space-y-3 rounded-2xl border border-white/10 bg-white/[0.04] p-5"
      aria-hidden="true"
    >
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-xs font-medium">
          KN
        </span>
        <span>
          <span className="block text-sm font-semibold">Karim Nassar</span>
          <span className="block text-xs text-white/50">
            Achievement · Public · 2 hours ago
          </span>
        </span>
      </div>
      <p className="text-sm leading-relaxed text-white/80">
        Forty years of satellite and buoy records, now published. Thank you to
        the CNRS-L marine team for three years of fieldwork.
      </p>
      <div className="flex items-center gap-3 rounded-xl border border-white/10 p-3">
        <div className="h-12 w-20 shrink-0 overflow-hidden rounded-lg">
          <PaperCover seed="login-sample" />
        </div>
        <div className="min-w-0 space-y-1">
          <p className="line-clamp-1 text-sm font-semibold">
            Sea-surface warming along the Lebanese coast
          </p>
          <AchievementMark status="VERIFIED" org="CNRS-L" />
        </div>
      </div>
      <p className="text-xs text-white/50">
        Congratulate 64 · Like 21 · 3 comments
      </p>
    </div>
  );
}

export default function LoginPage() {
  const { requestMagicLink } = useAuth();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<MagicLinkRequest>({
    resolver: zodResolver(magicLinkRequestSchema),
  });

  const onSubmit = async (data: MagicLinkRequest) => {
    try {
      await requestMagicLink(data);
      setSentTo(data.email);
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : 'The sign-in link could not be sent. Try again.',
      );
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background lg:flex-row">
      <section className="bg-[#0e1116] px-6 pt-6 pb-10 text-white sm:px-10 lg:flex lg:w-[52%] lg:flex-col lg:justify-between lg:px-14 lg:py-12">
        <Wordmark inverted />
        <div className="mt-10 space-y-6 lg:mt-0">
          <h1 className="max-w-lg text-4xl leading-[1.02] text-white md:text-5xl">
            Lebanon’s research community, in one place.
          </h1>
          <p className="max-w-md text-base leading-relaxed text-white/65">
            Posts from researchers and institutions, reading clubs that meet
            every week, and achievements verified by universities.
          </p>
          <div className="hidden pt-4 lg:block">
            <SamplePost />
          </div>
        </div>
        <p className="mt-8 hidden font-mono text-xs text-white/40 lg:block">
          AUB · LAU · USJ · LU · UOB · CNRS-L · and researchers abroad
        </p>
      </section>

      <section className="relative flex flex-1 items-center justify-center px-6 py-12 sm:px-10">
        <div className="absolute top-4 right-4">
          <ThemeToggle />
        </div>
        <div className="w-full max-w-sm space-y-8">
          {sentTo ? (
            <div className="animate-rise-in space-y-4" role="status">
              <h2 className="text-3xl">Check your inbox</h2>
              <p className="text-muted-foreground">
                We sent a sign-in link to{' '}
                <span className="font-semibold text-foreground">{sentTo}</span>.
                It works once and expires in 15 minutes. If this address is new
                to CedarScholar, the link creates your account.
              </p>
              <Button
                variant="outline"
                className="rounded-full"
                onClick={() => setSentTo(null)}
              >
                Use a different email
              </Button>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <h2 className="text-3xl">Sign in or join</h2>
                <p className="text-muted-foreground">
                  We’ll email you a one-time link. No password needed, and the
                  same link creates your account if you’re new.
                </p>
              </div>
              <form
                onSubmit={handleSubmit(onSubmit)}
                className="space-y-4"
                noValidate
              >
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@university.edu.lb"
                    className="h-12 rounded-2xl bg-card px-4"
                    aria-invalid={!!errors.email}
                    {...register('email')}
                  />
                  {errors.email && (
                    <p className="text-sm text-error">{errors.email.message}</p>
                  )}
                </div>
                <Button
                  type="submit"
                  className="group h-12 w-full rounded-2xl text-[15px] font-semibold"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Sending…
                    </>
                  ) : (
                    <>
                      Email me a sign-in link{' '}
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </>
                  )}
                </Button>
              </form>
              <p className="text-xs leading-relaxed text-muted-foreground">
                By continuing you agree that institutions you name may review
                the achievements you log.
              </p>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
