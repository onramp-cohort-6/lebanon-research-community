import { GoneException } from '@nestjs/common';
import {
  assertInvitationOpen,
  hashInvitationToken,
  invitationExpiry,
  newInvitationToken,
} from './invitation-rules';

describe('invitation rules', () => {
  const now = new Date('2026-12-20T12:00:00Z');
  const open = { acceptedAt: null, expiresAt: invitationExpiry(now) };

  it('lasts seven days', () => {
    expect(invitationExpiry(now)).toEqual(new Date('2026-12-27T12:00:00Z'));
  });

  it('lets an open invitation through until the moment it expires', () => {
    const lastMoment = new Date(open.expiresAt.getTime() - 1);
    expect(() => assertInvitationOpen(open, now)).not.toThrow();
    expect(() => assertInvitationOpen(open, lastMoment)).not.toThrow();
    expect(() => assertInvitationOpen(open, open.expiresAt)).toThrow(
      GoneException,
    );
  });

  it('refuses a used invitation, even before it expires', () => {
    expect(() =>
      assertInvitationOpen({ ...open, acceptedAt: now }, now),
    ).toThrow(/already been used/);
  });

  it('makes a new token each time, and a hash that does not contain it', () => {
    const token = newInvitationToken();
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(newInvitationToken()).not.toBe(token);
    expect(hashInvitationToken(token)).toMatch(/^[a-f0-9]{64}$/);
    expect(hashInvitationToken(token)).toBe(hashInvitationToken(token));
    expect(hashInvitationToken(token)).not.toBe(token);
  });
});
