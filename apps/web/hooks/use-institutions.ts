'use client';

import useSWR from 'swr';
import { useCallback } from 'react';
import type {
  InstitutionListResponse,
  InstitutionRequestCreateRequest,
  InstitutionRequestResponse,
} from '@repo/contracts';
import { apiPost, type ApiError } from '@/lib/api';
import { toQuery } from '@/lib/query';

export function useInstitutions() {
  const { data, error, isLoading } = useSWR<InstitutionListResponse, ApiError>(
    '/institutions',
    {
      revalidateIfStale: false,
    },
  );
  return { institutions: data?.institutions, error, isLoading };
}

/** Up to 20 institutions that match, the best first; none while `q` is empty. */
export function useInstitutionSearch(q: string) {
  const { data, error, isLoading } = useSWR<InstitutionListResponse, ApiError>(
    q ? `/institutions${toQuery({ q })}` : null,
  );
  return { institutions: data?.institutions, error, isLoading };
}

/** Ask a platform admin to list a missing institution (task-55). */
export function useRequestInstitution() {
  return useCallback(
    (body: InstitutionRequestCreateRequest) =>
      apiPost<InstitutionRequestResponse>('/institutions/requests', body),
    [],
  );
}
