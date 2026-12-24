'use client';

import useSWR from 'swr';
import type { InstitutionLeaderboardResponse } from '@repo/contracts';
import type { ApiError } from '@/lib/api';

export function useInstitutionLeaderboard() {
  const { data, error, isLoading } = useSWR<
    InstitutionLeaderboardResponse,
    ApiError
  >('/institutions/leaderboard');
  return { institutions: data?.institutions, error, isLoading };
}
