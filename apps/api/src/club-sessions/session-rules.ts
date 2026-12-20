import { BadRequestException } from '@nestjs/common';
import type { MembershipRole } from '@repo/db';

// The rules of task-32 (PROJECT_CONTEXT.md 4.3), as plain functions so every
// case is unit tested.

// A session has no end time, so it stays listed while it is probably still
// running: someone late can still find the room or the link
const STILL_RUNNING_MS = 2 * 60 * 60 * 1000;

/** Sessions that started before this are over and leave the upcoming lists. */
export function upcomingSince(now: Date): Date {
  return new Date(now.getTime() - STILL_RUNNING_MS);
}

/** A new time must be ahead; a session that keeps its time can still be edited. */
export function assertFutureStart(
  startsAt: Date,
  now: Date,
  current?: Date,
): void {
  if (current?.getTime() === startsAt.getTime()) return;
  if (startsAt <= now) {
    throw new BadRequestException('Pick a time in the future.');
  }
}

/** Hosting is for moderators and admins (PROJECT_CONTEXT.md 3, roles). */
export function assertCanHost(role: MembershipRole | undefined): void {
  if (role !== 'MODERATOR' && role !== 'ADMIN') {
    throw new BadRequestException(
      'The host must be a moderator or an admin of this club.',
    );
  }
}
