import {
  DECLINE_WAIT_DAYS,
  canAnswer,
  inDeclineWait,
  planSend,
  planRemove,
  sortedPair,
  statusFor,
  type PairRow,
} from './connection-rules';

const me = '00000000-0000-7000-8000-00000000000a';
const them = '00000000-0000-7000-8000-00000000000b';
const now = new Date('2026-12-18T12:00:00Z');
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);

const pending = (requesterId: string): PairRow => ({
  requesterId,
  status: 'PENDING',
  respondedAt: null,
  withdrawnAt: null,
});
const accepted: PairRow = {
  requesterId: me,
  status: 'ACCEPTED',
  respondedAt: daysAgo(1),
  withdrawnAt: null,
};
const declined = (
  requesterId: string,
  days: number,
  withdrawn = false,
): PairRow => ({
  requesterId,
  status: 'DECLINED',
  respondedAt: daysAgo(days),
  withdrawnAt: withdrawn ? daysAgo(0) : null,
});

describe('sortedPair', () => {
  it('stores the smaller id first, whatever the order and case', () => {
    expect(sortedPair(them, me)).toEqual([me, them]);
    expect(sortedPair(me.toUpperCase(), them)).toEqual([me, them]);
  });
});

describe('the decline wait', () => {
  it(`lasts ${DECLINE_WAIT_DAYS} days from the decline`, () => {
    expect(inDeclineWait(declined(me, DECLINE_WAIT_DAYS - 1), now)).toBe(true);
    expect(inDeclineWait(declined(me, DECLINE_WAIT_DAYS), now)).toBe(false);
    expect(inDeclineWait(pending(me), now)).toBe(false);
  });
});

describe('statusFor', () => {
  it('shows each side of a waiting request', () => {
    expect(statusFor(me, null, now)).toBe('NONE');
    expect(statusFor(me, pending(me), now)).toBe('PENDING_SENT');
    expect(statusFor(me, pending(them), now)).toBe('PENDING_RECEIVED');
    expect(statusFor(them, accepted, now)).toBe('CONNECTED');
  });

  it('never tells a declined sender: still sent during the wait', () => {
    expect(statusFor(me, declined(me, 3), now)).toBe('PENDING_SENT');
    expect(statusFor(me, declined(me, 3, true), now)).toBe('NONE');
    expect(statusFor(me, declined(me, 31), now)).toBe('NONE');
    // The one who declined sees nothing pending
    expect(statusFor(them, declined(me, 3), now)).toBe('NONE');
  });
});

describe('planSend', () => {
  it('creates a first request, and accepts one they already sent', () => {
    expect(planSend(me, null, now)).toBe('CREATE');
    expect(planSend(me, pending(them), now)).toBe('ACCEPT');
  });

  it('refuses a second request and a request to a connection', () => {
    expect(planSend(me, pending(me), now)).toBe('ALREADY_SENT');
    expect(planSend(me, accepted, now)).toBe('ALREADY_CONNECTED');
  });

  it('lets the one who declined ask at any time', () => {
    expect(planSend(them, declined(me, 1), now)).toBe('RESEND');
  });

  it('makes a declined sender wait, without telling them', () => {
    expect(planSend(me, declined(me, 3), now)).toBe('ALREADY_SENT');
    expect(planSend(me, declined(me, 3, true), now)).toBe('HOLD');
    expect(planSend(me, declined(me, 30), now)).toBe('RESEND');
  });
});

describe('planRemove', () => {
  describe('withdrawing a request (target REQUEST)', () => {
    const plan = (who: string, row: PairRow | null) =>
      planRemove(who, row, now, 'REQUEST');

    it('deletes my waiting request', () => {
      expect(plan(me, pending(me))).toBe('DELETE_REQUEST');
    });

    it('keeps a declined request on withdraw, so the wait does not restart', () => {
      expect(plan(me, declined(me, 3))).toBe('MARK_WITHDRAWN');
      expect(plan(me, declined(me, 3, true))).toBe('NOTHING_TO_REMOVE');
      expect(plan(me, declined(me, 31))).toBe('NOTHING_TO_REMOVE');
    });

    it('never ends a connection, even one I asked for', () => {
      expect(plan(me, accepted)).toBe('NOTHING_TO_REMOVE');
      expect(plan(them, accepted)).toBe('NOTHING_TO_REMOVE');
    });

    it("has nothing to withdraw on no row, someone else's request or their decline", () => {
      expect(plan(me, null)).toBe('NOTHING_TO_REMOVE');
      expect(plan(me, pending(them))).toBe('NOTHING_TO_REMOVE');
      expect(plan(me, declined(them, 3))).toBe('NOTHING_TO_REMOVE');
    });
  });

  describe('ending a connection (target CONNECTION)', () => {
    const plan = (who: string, row: PairRow | null) =>
      planRemove(who, row, now, 'CONNECTION');

    it('ends our connection, whichever of us asked first', () => {
      expect(plan(me, accepted)).toBe('DISCONNECT');
      expect(plan(them, accepted)).toBe('DISCONNECT');
    });

    it('never withdraws a request or touches a decline', () => {
      expect(plan(me, null)).toBe('NOTHING_TO_REMOVE');
      expect(plan(me, pending(me))).toBe('NOTHING_TO_REMOVE');
      expect(plan(me, pending(them))).toBe('NOTHING_TO_REMOVE');
      expect(plan(me, declined(me, 3))).toBe('NOTHING_TO_REMOVE');
    });
  });
});

describe('canAnswer', () => {
  it('answers only a waiting request the other person sent', () => {
    expect(canAnswer(me, pending(them))).toBe(true);
    expect(canAnswer(me, pending(me))).toBe(false);
    expect(canAnswer(me, accepted)).toBe(false);
    expect(canAnswer(me, declined(them, 1))).toBe(false);
    expect(canAnswer(me, null)).toBe(false);
  });
});
