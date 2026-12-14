import { ConflictException } from '@nestjs/common';
import type { AchievementStatus } from '@repo/contracts';

// What can happen to an achievement (PROJECT_CONTEXT.md 4.2, task-12):
// ASK      the owner asks the named organization (SELF_REPORTED or REJECTED)
// WITHDRAW the owner takes back a request still waiting (PENDING)
// VERIFY, REJECT  an admin of that organization or unit decides (PENDING)
// EDIT     the owner changes the entry; one that was already asked goes back
//          to PENDING and through the same check
export type AchievementMove = 'ASK' | 'WITHDRAW' | 'VERIFY' | 'REJECT' | 'EDIT';

const moves: Record<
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

const wording: Record<AchievementMove, string> = {
  ASK: 'ask for verification of',
  WITHDRAW: 'withdraw the request on',
  VERIFY: 'verify',
  REJECT: 'reject',
  EDIT: 'edit',
};

export function nextStatus(
  from: AchievementStatus,
  move: AchievementMove,
): AchievementStatus {
  const to = moves[from][move];
  if (!to) {
    throw new ConflictException(
      `You cannot ${wording[move]} an entry that is ${from.toLowerCase().replace('_', '-')}`,
    );
  }
  return to;
}
