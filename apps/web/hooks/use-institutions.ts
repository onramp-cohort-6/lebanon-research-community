'use client';

import useSWR from 'swr';
import type { InstitutionListResponse } from '@repo/contracts';
import type { ApiError } from '@/lib/api';

export function useInstitutions() {
  const { data, error, isLoading } = useSWR<InstitutionListResponse, ApiError>(
    '/institutions',
    {
      revalidateIfStale: false,
    },
  );
  return { institutions: data?.institutions, error, isLoading };
}
