'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { ArrowRight, Loader2 } from 'lucide-react';
import {
  meUpdateRequestSchema,
  type MeUpdateBody,
  type MeUpdateRequest,
} from '@repo/contracts';
import { useUser } from '@/hooks/use-auth';
import { useUpdateMe } from '@/hooks/use-me';
import { useInstitutions } from '@/hooks/use-institutions';
import { ApiError } from '@/lib/api';
import { returnTo } from '@/lib/return-to';
import { Wordmark } from '@/components/brand';
import { SubtopicPicker } from '@/components/subtopic-picker';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';

const fieldClass = 'h-11 rounded-xl bg-card px-3.5';

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-sm text-error">{message}</p> : null;
}

/** First visit after sign-up: who you are and where you work. */
export default function WelcomePage() {
  const router = useRouter();
  const { user, isLoading } = useUser();
  const { institutions } = useInstitutions();
  const updateMe = useUpdateMe();

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<MeUpdateRequest, unknown, MeUpdateBody>({
    resolver: zodResolver(meUpdateRequestSchema),
    defaultValues: { name: '', isAbroad: false },
  });

  // Someone who already finished this form goes straight to the home page, or back
  // to the invitation that brought them here
  useEffect(() => {
    if (user?.onboarded) router.replace(returnTo() ?? '/home');
    else if (user) reset({ name: user.name, isAbroad: false });
  }, [user, router, reset]);

  const onSubmit = async (body: MeUpdateBody) => {
    try {
      await updateMe(body);
      toast.success('Profile saved');
      router.replace(returnTo() ?? '/home');
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : 'Your profile could not be saved. Try again.',
      );
    }
  };

  const hasInstitution = !!watch('organizationId');

  return (
    <div className="min-h-dvh bg-background">
      <header className="mx-auto flex max-w-2xl items-center justify-between px-6 py-5">
        <Wordmark />
        <ThemeToggle />
      </header>

      <main className="mx-auto max-w-2xl px-6 pt-6 pb-16">
        {isLoading || !user ? (
          <Skeleton className="h-96 rounded-3xl" />
        ) : (
          <div className="animate-rise-in space-y-8">
            <div className="space-y-2">
              <p className="eyebrow">Your account is ready</p>
              <h1 className="text-3xl">Tell the community who you are</h1>
              <p className="max-w-lg text-muted-foreground">
                This appears next to your posts and on your profile. Only your
                name is required; you can change any of it later in Settings.
              </p>
            </div>

            <form
              onSubmit={handleSubmit(onSubmit)}
              noValidate
              className="space-y-5 rounded-3xl border border-border bg-card/60 p-5 sm:p-6"
            >
              <div className="space-y-2">
                <Label htmlFor="name">Full name</Label>
                <Input
                  id="name"
                  autoComplete="name"
                  placeholder="Layla Haddad"
                  className={fieldClass}
                  aria-invalid={!!errors.name}
                  {...register('name')}
                />
                <FieldError message={errors.name?.message} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="headline">Headline</Label>
                <Input
                  id="headline"
                  placeholder="Associate Professor of Computer Science"
                  className={fieldClass}
                  aria-invalid={!!errors.headline}
                  {...register('headline')}
                />
                <FieldError message={errors.headline?.message} />
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="organizationId">Institution</Label>
                  <select
                    id="organizationId"
                    className={`${fieldClass} w-full border border-input text-sm`}
                    {...register('organizationId', {
                      setValueAs: (v: string) => v || undefined,
                    })}
                  >
                    <option value="">None for now</option>
                    {institutions?.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                  <FieldError message={errors.organizationId?.message} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="title">Title</Label>
                  <Input
                    id="title"
                    placeholder={
                      hasInstitution
                        ? 'Associate Professor'
                        : 'Choose an institution first'
                    }
                    disabled={!hasInstitution}
                    className={fieldClass}
                    aria-invalid={!!errors.title}
                    {...register('title')}
                  />
                  <FieldError message={errors.title?.message} />
                </div>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="city">City</Label>
                  <Input
                    id="city"
                    autoComplete="address-level2"
                    placeholder="Beirut"
                    className={fieldClass}
                    {...register('city')}
                  />
                </div>
                <label className="flex items-center gap-2.5 self-end pb-3 text-sm">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-cedar-700"
                    {...register('isAbroad')}
                  />
                  I work outside Lebanon
                </label>
              </div>

              <SubtopicPicker
                id="interests"
                label="Research interests (optional)"
                value={watch('interests') ?? []}
                onChange={(v) => setValue('interests', v)}
                max={10}
              />

              <p className="text-[13px] text-muted-foreground">
                Your institution isn&apos;t listed? Pick none for now. New
                institutions are added after a platform admin checks them.
              </p>

              <Button
                type="submit"
                className="group h-11 w-full rounded-xl text-[15px] font-semibold sm:w-auto sm:px-6"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Saving…
                  </>
                ) : (
                  <>
                    Save and open my feed
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </>
                )}
              </Button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
