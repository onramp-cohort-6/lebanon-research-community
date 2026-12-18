import { ConflictException } from '@nestjs/common';
import type { AchievementStatus } from '@repo/contracts';
import { nextStatus, type AchievementMove } from './achievement-status';

// Every status crossed with every move. Expected values come from the
// task-12 calls (PROJECT_CONTEXT 4.2; Jihad, Dec 14): ask only a
// self-reported or rejected entry; withdraw only a pending one; decide only a
// pending one; an edit of an entry already asked goes back to PENDING.
const allowed: Record<
  AchievementStatus,
  Partial<Record<AchievementMove, AchievementStatus>>
> = {
  SELF_REPORTED: { ASK: 'PENDING', EDIT: 'SELF_REPORTED' },
  PENDING: {
    WITHDRAW: 'SELF_REPORTED',
    VERIFY: 'VERIFIED',
    REJECT: 'REJECTED',
    EDIT: 'PENDING',
  },
  VERIFIED: { EDIT: 'PENDING' },
  REJECTED: { ASK: 'PENDING', EDIT: 'PENDING' },
};
const statuses = Object.keys(allowed) as AchievementStatus[];
const moves: AchievementMove[] = [
  'ASK',
  'WITHDRAW',
  'VERIFY',
  'REJECT',
  'EDIT',
];

describe('nextStatus', () => {
  for (const from of statuses) {
    for (const move of moves) {
      const to = allowed[from][move];
      if (to) {
        it(`${from} + ${move} -> ${to}`, () => {
          expect(nextStatus(from, move)).toBe(to);
        });
      } else {
        it(`${from} + ${move} is refused`, () => {
          expect(() => nextStatus(from, move)).toThrow(ConflictException);
        });
      }
    }
  }

  it('allows exactly 9 of the 20 moves', () => {
    const ok = statuses.flatMap((s) => moves.filter((m) => allowed[s][m]));
    expect(ok).toHaveLength(9);
  });
});
