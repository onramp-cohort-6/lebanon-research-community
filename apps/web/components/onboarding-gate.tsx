'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@/hooks/use-auth';

/** Sends a new account to the first-visit form before any other page. */
export function OnboardingGate() {
  const { user } = useUser();
  const router = useRouter();

  useEffect(() => {
    if (user && !user.onboarded) router.replace('/welcome');
  }, [user, router]);

  return null;
}
