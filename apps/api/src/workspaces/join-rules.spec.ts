import { ConflictException, ForbiddenException } from '@nestjs/common';
import { planJoin } from './join-rules';

describe('planJoin', () => {
  const nobody = { isMember: false, hasPending: false };

  it('joins an open club at once', () => {
    expect(planJoin('OPEN', nobody)).toBe('JOIN');
  });

  it('files a request for a club that approves its members', () => {
    expect(planJoin('APPROVAL_REQUIRED', nobody)).toBe('REQUEST');
  });

  it('refuses an invite only club', () => {
    expect(() => planJoin('INVITE_ONLY', nobody)).toThrow(ForbiddenException);
  });

  it('refuses an unknown policy like an invite only club', () => {
    expect(() => planJoin('SOMETHING_ELSE', nobody)).toThrow(
      ForbiddenException,
    );
  });

  it.each(['OPEN', 'APPROVAL_REQUIRED', 'INVITE_ONLY'])(
    'tells a member of a %s club they are already in',
    (policy) => {
      const act = () => planJoin(policy, { isMember: true, hasPending: false });
      expect(act).toThrow(ConflictException);
      expect(act).toThrow('You are already a member of this club.');
    },
  );

  it.each(['OPEN', 'APPROVAL_REQUIRED', 'INVITE_ONLY'])(
    'tells someone with a waiting request on a %s club to wait',
    (policy) => {
      const act = () => planJoin(policy, { isMember: false, hasPending: true });
      expect(act).toThrow(ConflictException);
      expect(act).toThrow('Your request to join is already waiting.');
    },
  );

  it('answers already a member before already waiting', () => {
    expect(() =>
      planJoin('OPEN', { isMember: true, hasPending: true }),
    ).toThrow('You are already a member of this club.');
  });
});
