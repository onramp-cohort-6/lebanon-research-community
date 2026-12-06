import type { OrganizationStatus } from '@repo/contracts';
import { organizationStatusLabel } from '@/lib/format';
import { cn } from '@/lib/utils';

export function OrganizationStatusChip({
  status,
}: {
  status: OrganizationStatus;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[11px] tracking-wide uppercase',
        status === 'ACTIVE' && 'border-cedar-200 bg-cedar-50 text-cedar-800',
        status === 'PENDING' && 'border-gray-300 bg-card text-ink',
        (status === 'REJECTED' || status === 'SUSPENDED') &&
          'border-error/30 bg-error-light text-error',
      )}
    >
      {organizationStatusLabel[status]}
    </span>
  );
}
