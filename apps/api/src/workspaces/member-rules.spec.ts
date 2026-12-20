import { ConflictException } from '@nestjs/common';
import { assertKeepsAnAdmin, canUndoApproval } from './member-rules';

describe('assertKeepsAnAdmin', () => {
  it('refuses demoting the only admin', () => {
    const act = () => assertKeepsAnAdmin('ADMIN', 'MEMBER', 1);
    expect(act).toThrow(ConflictException);
    expect(act).toThrow('A club needs at least one admin.');
  });

  it('refuses demoting an admin to moderator when none else is left', () => {
    expect(() => assertKeepsAnAdmin('ADMIN', 'MODERATOR', 1)).toThrow(
      ConflictException,
    );
  });

  it('refuses when the count is somehow zero', () => {
    expect(() => assertKeepsAnAdmin('ADMIN', 'MEMBER', 0)).toThrow(
      ConflictException,
    );
  });

  it('allows demoting one of two admins', () => {
    expect(() => assertKeepsAnAdmin('ADMIN', 'MEMBER', 2)).not.toThrow();
  });

  it('allows keeping the admin role', () => {
    expect(() => assertKeepsAnAdmin('ADMIN', 'ADMIN', 1)).not.toThrow();
  });

  it.each([
    ['MEMBER', 'ADMIN'],
    ['MEMBER', 'MODERATOR'],
    ['MODERATOR', 'MEMBER'],
    ['MODERATOR', 'ADMIN'],
  ])('does not care about the admin count for %s to %s', (from, to) => {
    expect(() => assertKeepsAnAdmin(from, to, 1)).not.toThrow();
  });
});

describe('canUndoApproval', () => {
  const now = new Date('2026-12-19T12:00:00.000Z');
  const ago = (ms: number) => new Date(now.getTime() - ms);
  const minute = 60_000;

  it('allows an approval just made', () => {
    expect(canUndoApproval(now, now)).toBe(true);
  });

  it('allows 14:59', () => {
    expect(canUndoApproval(ago(14 * minute + 59_000), now)).toBe(true);
  });

  it('allows exactly 15:00', () => {
    expect(canUndoApproval(ago(15 * minute), now)).toBe(true);
  });

  it('refuses 15:01', () => {
    expect(canUndoApproval(ago(15 * minute + 1_000), now)).toBe(false);
  });

  it('allows a decision up to a minute ahead (clock skew)', () => {
    expect(canUndoApproval(ago(-minute), now)).toBe(true);
  });

  it('refuses a decision more than a minute ahead', () => {
    expect(canUndoApproval(ago(-minute - 1), now)).toBe(false);
  });
});
