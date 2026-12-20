import { GoneException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';

// The rules of task-14, as plain functions so every case is unit tested.

export const INVITATION_DAYS = 7;

const DAY_MS = 86_400_000;

export const newInvitationToken = (): string => randomBytes(32).toString('hex');

/**
 * What the database keeps instead of the token. A plain SHA-256 is enough: the
 * token is 256 random bits, so there is nothing to guess from a stolen hash.
 */
export const hashInvitationToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

export const invitationExpiry = (now: Date): Date =>
  new Date(now.getTime() + INVITATION_DAYS * DAY_MS);

/** Throws 410 when the invitation was accepted already or ran out of time. */
export function assertInvitationOpen(
  invitation: { acceptedAt: Date | null; expiresAt: Date },
  now: Date,
): void {
  if (invitation.acceptedAt) {
    throw new GoneException('This invitation has already been used.');
  }
  if (invitation.expiresAt <= now) {
    throw new GoneException(
      'This invitation has expired. Ask an admin of the club for a new one.',
    );
  }
}
