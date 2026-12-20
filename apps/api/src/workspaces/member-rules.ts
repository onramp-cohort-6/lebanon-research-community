import { ConflictException } from '@nestjs/common';

// The rules of task-15, as plain functions so every case is unit tested.

/** How long after deciding an admin can put an approval back in the queue. */
export const UNDO_APPROVAL_MINUTES = 15;

const MINUTE_MS = 60_000;

/** Throws 409 when the change would leave the club with no admin. */
export function assertKeepsAnAdmin(
  current: string,
  next: string,
  adminCount: number,
): void {
  if (current === 'ADMIN' && next !== 'ADMIN' && adminCount <= 1) {
    throw new ConflictException(
      'A club needs at least one admin. Make someone else an admin first.',
    );
  }
}

/**
 * Whether an approval decided at `decidedAt` can still be undone at `now`:
 * up to 15 minutes later, inclusive. A time up to a minute ahead of `now`
 * (clock skew between servers) counts as just decided; further ahead is not
 * believed.
 */
export function canUndoApproval(decidedAt: Date, now: Date): boolean {
  const age = now.getTime() - decidedAt.getTime();
  return age >= -MINUTE_MS && age <= UNDO_APPROVAL_MINUTES * MINUTE_MS;
}
