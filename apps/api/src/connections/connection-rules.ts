import type { ConnectionStatus } from '@repo/contracts';

// The rules of task-11 (PROJECT_CONTEXT.md 4.1), as plain functions so every
// case is unit tested. The service reads the pair's row, asks these what to
// do, and writes only if the row is still as it read it.

/** After a decline, the sender may ask again once this many days have passed. */
export const DECLINE_WAIT_DAYS = 30;
const WAIT_MS = DECLINE_WAIT_DAYS * 24 * 60 * 60 * 1000;

/** The pair's row, as the rules need it; null when the two never connected. */
export interface PairRow {
  requesterId: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED';
  respondedAt: Date | null;
  withdrawnAt: Date | null;
}

/** The two user ids in the order the table stores them (user_low_id first). */
export function sortedPair(a: string, b: string): [string, string] {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  return x < y ? [x, y] : [y, x];
}

/** True while a declined sender still has to wait before asking again. */
export function inDeclineWait(row: PairRow, now: Date): boolean {
  return (
    row.status === 'DECLINED' &&
    row.respondedAt !== null &&
    now.getTime() - row.respondedAt.getTime() < WAIT_MS
  );
}

/**
 * How the pair looks to `me`. A declined sender is never told: they keep
 * seeing their request as sent until the wait ends or they withdraw it.
 */
export function statusFor(
  me: string,
  row: PairRow | null,
  now: Date,
): Exclude<ConnectionStatus, 'SELF'> {
  if (!row) return 'NONE';
  const mine = row.requesterId === me;
  switch (row.status) {
    case 'ACCEPTED':
      return 'CONNECTED';
    case 'PENDING':
      return mine ? 'PENDING_SENT' : 'PENDING_RECEIVED';
    case 'DECLINED':
      return mine && inDeclineWait(row, now) && !row.withdrawnAt
        ? 'PENDING_SENT'
        : 'NONE';
  }
}

export type SendPlan =
  | 'CREATE' // a first request
  | 'ACCEPT' // they already asked me: connecting accepts theirs
  | 'RESEND' // a new request on a declined pair: by the one who declined, or after the wait
  | 'HOLD' // a declined sender asks again during the wait: it looks sent, nobody is bothered
  | 'ALREADY_SENT'
  | 'ALREADY_CONNECTED';

export function planSend(me: string, row: PairRow | null, now: Date): SendPlan {
  if (!row) return 'CREATE';
  const mine = row.requesterId === me;
  switch (row.status) {
    case 'ACCEPTED':
      return 'ALREADY_CONNECTED';
    case 'PENDING':
      return mine ? 'ALREADY_SENT' : 'ACCEPT';
    case 'DECLINED':
      if (!mine || !inDeclineWait(row, now)) return 'RESEND';
      return row.withdrawnAt ? 'HOLD' : 'ALREADY_SENT';
  }
}

export type RemovePlan =
  | 'DELETE_REQUEST' // my waiting request
  | 'MARK_WITHDRAWN' // my declined request I still see as sent
  | 'DISCONNECT' // our connection, whoever asked first (task-66)
  | 'NOTHING_TO_REMOVE';

/** What a remove call means: withdraw my request, or end our connection. */
export type RemoveTarget = 'REQUEST' | 'CONNECTION';

/**
 * Remove, from `me`'s side of the pair, only what `target` names, so a stale
 * screen never does the other one. `row` is always the pair of `me` and the
 * other person, so an accepted row is mine to end whichever of us asked.
 * Ending it deletes the row: nobody is told, and either can ask again at once.
 */
export function planRemove(
  me: string,
  row: PairRow | null,
  now: Date,
  target: RemoveTarget,
): RemovePlan {
  if (!row) return 'NOTHING_TO_REMOVE';
  if (target === 'CONNECTION') {
    return row.status === 'ACCEPTED' ? 'DISCONNECT' : 'NOTHING_TO_REMOVE';
  }
  if (row.requesterId !== me) return 'NOTHING_TO_REMOVE';
  if (row.status === 'PENDING') return 'DELETE_REQUEST';
  // A declined request the sender still sees as sent: keep the row, so
  // withdrawing does not restart the wait
  if (row.status === 'DECLINED' && inDeclineWait(row, now) && !row.withdrawnAt)
    return 'MARK_WITHDRAWN';
  return 'NOTHING_TO_REMOVE';
}

/** Accept and decline answer a waiting request the other person sent. */
export function canAnswer(me: string, row: PairRow | null): boolean {
  return row?.status === 'PENDING' && row.requesterId !== me;
}
