'use client';

import useSWR from 'swr';
import type { PaperDetailResponse } from '@repo/contracts';
import type { ApiError } from '@/lib/api';

export function usePaperDetail(id: string) {
  const { data, error, isLoading } = useSWR<PaperDetailResponse, ApiError>(
    `/papers/${id}`,
  );
  return { paper: data, error, isLoading };
}
