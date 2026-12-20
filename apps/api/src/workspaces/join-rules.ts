import { ConflictException, ForbiddenException } from '@nestjs/common';

// The rules of task-13 (PROJECT_CONTEXT.md 4.3), as a plain function so every
// case is unit tested. The service reads the caller's state, asks this what
// to do, and writes it.

/** JOIN makes the caller a member at once; REQUEST files a request to approve. */
export type JoinPlan = 'JOIN' | 'REQUEST';

/** Throws the answer for a caller who cannot join; otherwise what joining means. */
export function planJoin(
  joinPolicy: string,
  state: { isMember: boolean; hasPending: boolean },
): JoinPlan {
  if (state.isMember) {
    throw new ConflictException('You are already a member of this club.');
  }
  if (state.hasPending) {
    throw new ConflictException('Your request to join is already waiting.');
  }
  if (joinPolicy === 'OPEN') return 'JOIN';
  if (joinPolicy === 'APPROVAL_REQUIRED') return 'REQUEST';
  throw new ForbiddenException(
    'This club is invite only. Ask an admin for an invitation.',
  );
}
