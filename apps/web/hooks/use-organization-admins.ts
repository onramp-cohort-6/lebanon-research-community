'use client';

import useSWR, { useSWRConfig } from 'swr';
import { useCallback } from 'react';
import type {
  OrganizationAdminListResponse,
  OrganizationAdminsUpdateRequest,
} from '@repo/contracts';
import { apiPut, type ApiError } from '@/lib/api';

/** The admins of a whole institution, for one of them (task-55). */
export function useOrganizationAdmins(organizationId: string) {
  const path = `/organizations/${organizationId}/admins`;
  const { data, error, isLoading, mutate } = useSWR<
    OrganizationAdminListResponse,
    ApiError
  >(path);
  const { mutate: mutateAll } = useSWRConfig();

  const save = useCallback(
    async (body: OrganizationAdminsUpdateRequest) => {
      const saved = await apiPut<OrganizationAdminListResponse>(path, body);
      await mutate(saved, { revalidate: false });
      // Removing yourself changes which queue you may see
      await mutateAll(
        (key) =>
          typeof key === 'string' &&
          key.startsWith('/achievements/verification-queue'),
      );
      return saved;
    },
    [path, mutate, mutateAll],
  );

  return {
    admins: data?.admins,
    error,
    isLoading,
    save,
    reload: () => mutate(),
  };
}
