import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@repo/db';
import type {
  ConnectionListResponse,
  ConnectionPageRequest,
  ConnectionPersonResponse,
  ConnectionRequestListRequest,
  ConnectionRequestListResponse,
  ConnectionStateResponse,
} from '@repo/contracts';
import { PrismaService } from '../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ResearchersService } from '../researchers/researchers.service';
import {
  DECLINE_WAIT_DAYS,
  canAnswer,
  planSend,
  planRemove,
  sortedPair,
  type PairRow,
  type RemoveTarget,
} from './connection-rules';

export const PAGE_SIZE = 20;
// Someone changed the pair between our read and our write: read again
const ATTEMPTS = 3;

const pairSelect = {
  id: true,
  userLowId: true,
  userHighId: true,
  requesterId: true,
  status: true,
  respondedAt: true,
  withdrawnAt: true,
} satisfies Prisma.ConnectionSelect;
type Pair = PairRow & { id: string; userLowId: string; userHighId: string };

/** Whether a conditional write found the row as it was read. */
type Outcome = 'DONE' | 'CHANGED';

/** Where a page ends: the sort time and id of its last row. */
interface Cursor {
  at: Date;
  id: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function encodeCursor(c: Cursor): string {
  return Buffer.from(`${c.at.toISOString()}|${c.id}`).toString('base64url');
}

export function decodeCursor(value: string | undefined): Cursor | null {
  if (!value) return null;
  const [at, id] = Buffer.from(value, 'base64url').toString().split('|');
  const date = new Date(at ?? '');
  if (!id || !UUID.test(id) || Number.isNaN(date.getTime())) {
    throw new BadRequestException('Invalid cursor');
  }
  return { at: date, id };
}

/**
 * Connections between researchers (task-11, PROJECT_CONTEXT.md 4.1). The
 * rules are in connection-rules.ts; this reads the pair, applies them, and
 * writes only if the row is still as it was read, so two people acting at
 * once can't both win. Connections belong to people, not to a workspace.
 */
@Injectable()
export class ConnectionsService {
  private readonly logger = new Logger(ConnectionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly researchers: ResearchersService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Connect: a new request, or accepting the one they already sent. */
  async send(me: string, other: string): Promise<ConnectionStateResponse> {
    // A request from an account without a profile could not be shown to,
    // or answered by, the person it was sent to
    if (me !== other && !(await this.researchers.isVisible(me))) {
      throw new ForbiddenException(
        'Finish your profile before connecting with people.',
      );
    }
    return this.act(me, other, async (pair, now) => {
      const plan = planSend(me, pair, now);
      switch (plan) {
        case 'ALREADY_SENT':
          throw new ConflictException('You already sent a request.');
        case 'ALREADY_CONNECTED':
          throw new ConflictException('You are already connected.');
        case 'CREATE':
          return this.create(me, other, now);
        case 'ACCEPT':
          return this.answer(pair as Pair, other, 'ACCEPTED', now);
        case 'RESEND':
          // A new request is a new row, so no answer given with the old
          // request's id can land on it
          return this.replace(
            pair as Pair,
            { requesterId: me, status: 'PENDING', requestedAt: now },
            // A real new request: the other person is told
            other,
          );
        case 'HOLD':
          // Looks exactly like a real new request to the sender (new id, new
          // sent time), but stays declined: nobody is asked again, and the
          // wait still counts from the decline
          return this.replace(pair as Pair, {
            requesterId: me,
            status: 'DECLINED',
            requestedAt: now,
            respondedAt: (pair as Pair).respondedAt,
          });
      }
    });
  }

  accept(
    me: string,
    other: string,
    requestId: string,
  ): Promise<ConnectionStateResponse> {
    return this.respond(me, other, requestId, 'ACCEPTED');
  }

  decline(
    me: string,
    other: string,
    requestId: string,
  ): Promise<ConnectionStateResponse> {
    return this.respond(me, other, requestId, 'DECLINED');
  }

  /**
   * Remove what `target` names, and nothing else: withdraw the request I
   * sent, or end our connection (task-66), for either of us. Ending it
   * deletes the row, so nobody is told and either can ask again; both
   * connection counts and every mutual count drop at once, because they are
   * counted from the rows.
   */
  remove(
    me: string,
    other: string,
    target: RemoveTarget,
  ): Promise<ConnectionStateResponse> {
    return this.act(me, other, async (pair, now) => {
      const plan = planRemove(me, pair, now, target);
      if (plan === 'NOTHING_TO_REMOVE') {
        throw new NotFoundException(
          target === 'CONNECTION'
            ? 'You are not connected with this person.'
            : 'No request to withdraw.',
        );
      }
      const p = pair as Pair;
      if (plan === 'MARK_WITHDRAWN') {
        // Kept, so withdrawing does not restart the wait
        return this.write(p, { withdrawnAt: now });
      }
      if (plan === 'DISCONNECT') {
        const { count } = await this.prisma.connection.deleteMany({
          where: { id: p.id, status: 'ACCEPTED' },
        });
        // Someone ended it first. Reading the pair again could find a newer
        // request and withdraw that instead, so stop here
        if (count === 0) {
          throw new NotFoundException(
            'You are not connected with this person.',
          );
        }
        this.logger.log(`connection ${p.id} ended by ${me}`);
        return 'DONE';
      }
      const { count } = await this.prisma.connection.deleteMany({
        where: { id: p.id, status: 'PENDING', requesterId: me },
      });
      return count === 1 ? 'DONE' : 'CHANGED';
    });
  }

  /** A researcher's connections, newest first, with mutuals for the viewer. */
  async listConnections(
    viewerId: string,
    id: string,
    query: ConnectionPageRequest,
  ): Promise<ConnectionListResponse> {
    const cursor = decodeCursor(query.cursor);
    await this.researchers.assertVisible(id);
    const where = {
      status: 'ACCEPTED',
      OR: [{ userLowId: id }, { userHighId: id }],
    } satisfies Prisma.ConnectionWhereInput;
    const [found, total] = await Promise.all([
      this.prisma.connection.findMany({
        where: { AND: [where, after('respondedAt', cursor)] },
        select: {
          id: true,
          userLowId: true,
          userHighId: true,
          respondedAt: true,
        },
        orderBy: [{ respondedAt: 'desc' }, { id: 'desc' }],
        take: PAGE_SIZE + 1,
      }),
      this.prisma.connection.count({ where }),
    ]);
    const rows = found.slice(0, PAGE_SIZE);
    const last = rows.at(-1);
    const items = await this.people(
      viewerId,
      rows.map((r) => ({
        id: r.userLowId === id ? r.userHighId : r.userLowId,
        since: r.respondedAt as Date,
        requestId: null,
      })),
    );
    return {
      items,
      total,
      nextCursor:
        found.length > PAGE_SIZE && last
          ? encodeCursor({ at: last.respondedAt as Date, id: last.id })
          : null,
    };
  }

  /**
   * Requests waiting for me, or that I sent. A declined request stays in the
   * sender's list during the wait, as it does on the profile: nobody is told
   * they were declined.
   */
  async listRequests(
    me: string,
    query: ConnectionRequestListRequest,
  ): Promise<ConnectionRequestListResponse> {
    const cursor = decodeCursor(query.cursor);
    const isSent = query.direction === 'SENT';
    const received = {
      status: 'PENDING',
      requesterId: { not: me },
      OR: [{ userLowId: me }, { userHighId: me }],
    } satisfies Prisma.ConnectionWhereInput;
    const waitStart = new Date(
      Date.now() - DECLINE_WAIT_DAYS * 24 * 60 * 60 * 1000,
    );
    const sent = {
      requesterId: me,
      OR: [
        { status: 'PENDING' },
        {
          status: 'DECLINED',
          withdrawnAt: null,
          respondedAt: { gt: waitStart },
        },
      ],
    } satisfies Prisma.ConnectionWhereInput;
    const where = isSent ? sent : received;

    const [found, receivedCount, sentCount] = await Promise.all([
      this.prisma.connection.findMany({
        where: { AND: [where, after('requestedAt', cursor)] },
        select: {
          id: true,
          userLowId: true,
          userHighId: true,
          requestedAt: true,
        },
        orderBy: [{ requestedAt: 'desc' }, { id: 'desc' }],
        take: PAGE_SIZE + 1,
      }),
      this.prisma.connection.count({ where: received }),
      this.prisma.connection.count({ where: sent }),
    ]);
    const rows = found.slice(0, PAGE_SIZE);
    const last = rows.at(-1);
    const items = await this.people(
      me,
      rows.map((r) => ({
        id: r.userLowId === me ? r.userHighId : r.userLowId,
        since: r.requestedAt,
        // Only the person asked answers, so only they get the request's id
        requestId: isSent ? null : r.id,
      })),
    );
    return {
      items,
      total: isSent ? sentCount : receivedCount,
      nextCursor:
        found.length > PAGE_SIZE && last
          ? encodeCursor({ at: last.requestedAt, id: last.id })
          : null,
      counts: { received: receivedCount, sent: sentCount },
    };
  }

  // ---------------------------------------------------------------- helpers

  /**
   * Accept or decline one request. The answer names the request it was given
   * for: if the sender withdrew it and asked again meanwhile, the newer
   * request is not answered for them.
   */
  private respond(
    me: string,
    other: string,
    requestId: string,
    status: 'ACCEPTED' | 'DECLINED',
  ): Promise<ConnectionStateResponse> {
    return this.act(me, other, (pair, now) => {
      if (!canAnswer(me, pair)) {
        throw new NotFoundException('No request from this person.');
      }
      if ((pair as Pair).id !== requestId.toLowerCase()) {
        throw new ConflictException(
          'This person sent a newer request. Look at it again before answering.',
        );
      }
      return this.answer(pair as Pair, other, status, now);
    });
  }

  /**
   * Reads the pair, lets `step` decide and write, and returns the new state.
   * A step that finds the row changed under it is run again on a fresh read.
   */
  private async act(
    me: string,
    other: string,
    step: (pair: Pair | null, now: Date) => Promise<Outcome>,
  ): Promise<ConnectionStateResponse> {
    if (me === other) {
      throw new BadRequestException('You cannot connect to yourself.');
    }
    await this.researchers.assertVisible(other);
    const [userLowId, userHighId] = sortedPair(me, other);
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      const pair = (await this.prisma.connection.findUnique({
        where: { userLowId_userHighId: { userLowId, userHighId } },
        select: pairSelect,
      })) as Pair | null;
      if ((await step(pair, new Date())) === 'DONE') {
        return this.state(me, other);
      }
      this.logger.log(
        `connection ${me}/${other} changed meanwhile, reading again`,
      );
    }
    throw new ConflictException(
      'This connection changed while you were acting on it. Try again.',
    );
  }

  private async create(me: string, other: string, now: Date): Promise<Outcome> {
    const [userLowId, userHighId] = sortedPair(me, other);
    try {
      const notificationId = await this.prisma.forUser(me, async (tx) => {
        const { id } = await tx.connection.create({
          data: { userLowId, userHighId, requesterId: me, requestedAt: now },
          select: { id: true },
        });
        return this.tellOfRequest(tx, id, me, other, now);
      });
      await this.notifications.dispatch([notificationId], null);
      this.logger.log(`connection request ${me} -> ${other}`);
      return 'DONE';
    } catch (error) {
      // They asked at the same moment: the unique pair let only one in
      if ((error as { code?: string }).code === 'P2002') return 'CHANGED';
      throw error;
    }
  }

  private async answer(
    pair: Pair,
    requesterId: string,
    status: 'ACCEPTED' | 'DECLINED',
    now: Date,
  ): Promise<Outcome> {
    const accepter =
      pair.userLowId === requesterId ? pair.userHighId : pair.userLowId;
    const result = await this.prisma.forUser(accepter, async (tx) => {
      const { count } = await tx.connection.updateMany({
        where: { id: pair.id, status: 'PENDING', requesterId },
        data: { status, respondedAt: now },
      });
      // Nobody is told of a decline
      if (count !== 1 || status !== 'ACCEPTED') return { count, id: null };
      const name = await this.nameOf(tx, accepter);
      const id = await this.notifications.create(tx, {
        userId: requesterId,
        workspaceId: null,
        kind: 'CONNECTION_ACCEPTED',
        text: `${name} accepted your connection request`,
        href: `/community/${accepter}`,
        key: `connection-accepted:${pair.id}:${now.toISOString()}`,
        email: true,
      });
      return { count, id };
    });
    if (result.count === 1) {
      await this.notifications.dispatch([result.id], null);
      this.logger.log(`connection ${pair.id} ${status.toLowerCase()}`);
    }
    return result.count === 1 ? 'DONE' : 'CHANGED';
  }

  /**
   * Swaps the pair's row for a new one (a new id), only if the old row is
   * still exactly as it was read.
   */
  private async replace(
    pair: Pair,
    data: Omit<
      Prisma.ConnectionUncheckedCreateInput,
      'id' | 'userLowId' | 'userHighId'
    >,
    /** Who to tell about the new request; null when nobody is told. */
    notify: string | null = null,
  ): Promise<Outcome> {
    const result = await this.prisma.forUser(data.requesterId, async (tx) => {
      const { count } = await tx.connection.deleteMany({
        where: unchanged(pair),
      });
      if (count !== 1) return null;
      const { id } = await tx.connection.create({
        data: {
          ...data,
          userLowId: pair.userLowId,
          userHighId: pair.userHighId,
        },
        select: { id: true },
      });
      const notificationId = notify
        ? await this.tellOfRequest(
            tx,
            id,
            data.requesterId,
            notify,
            data.requestedAt as Date,
          )
        : null;
      return { notificationId };
    });
    if (!result) return 'CHANGED';
    await this.notifications.dispatch([result.notificationId], null);
    return 'DONE';
  }

  /** Writes "X asked to connect with you" for the other person, in `tx`. */
  private async tellOfRequest(
    tx: Prisma.TransactionClient,
    connectionId: string,
    requesterId: string,
    recipientId: string,
    now: Date,
  ): Promise<string | null> {
    const name = await this.nameOf(tx, requesterId);
    return this.notifications.create(tx, {
      userId: recipientId,
      workspaceId: null,
      kind: 'CONNECTION_REQUEST',
      text: `${name} asked to connect with you`,
      href: '/connections',
      key: `connection-request:${connectionId}:${now.toISOString()}`,
      email: true,
    });
  }

  private async nameOf(
    tx: Prisma.TransactionClient,
    userId: string,
  ): Promise<string> {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { name: true },
    });
    return user?.name || 'Someone';
  }

  /** Updates the pair only if it is still exactly as it was read. */
  private async write(
    pair: Pair,
    data: Prisma.ConnectionUncheckedUpdateManyInput,
  ): Promise<Outcome> {
    const { count } = await this.prisma.connection.updateMany({
      where: unchanged(pair),
      data,
    });
    return count === 1 ? 'DONE' : 'CHANGED';
  }

  private async state(
    me: string,
    other: string,
  ): Promise<ConnectionStateResponse> {
    const [{ connectionStatus }, counts] = await Promise.all([
      this.researchers.connectionBetween(me, other),
      this.researchers.connectionCounts([other]),
    ]);
    return { connectionStatus, connectionCount: counts.get(other) ?? 0 };
  }

  private async people(
    viewerId: string,
    rows: { id: string; since: Date; requestId: string | null }[],
  ): Promise<ConnectionPersonResponse[]> {
    const ids = rows.map((r) => r.id);
    const [summaries, mutual] = await Promise.all([
      this.researchers.summaries(ids),
      this.researchers.mutualCounts(viewerId, ids),
    ]);
    const byId = new Map(summaries.map((s) => [s.id, s]));
    return rows.flatMap((r) => {
      const researcher = byId.get(r.id);
      if (!researcher) return [];
      return [
        {
          researcher,
          since: r.since.toISOString(),
          requestId: r.requestId,
          mutualConnectionCount:
            r.id === viewerId ? 0 : (mutual.get(r.id) ?? 0),
        },
      ];
    });
  }
}

/** Rows after the cursor, in (time desc, id desc) order. */
function after(
  field: 'requestedAt' | 'respondedAt',
  cursor: Cursor | null,
): Prisma.ConnectionWhereInput {
  if (!cursor) return {};
  return {
    OR: [
      { [field]: { lt: cursor.at } },
      { [field]: cursor.at, id: { lt: cursor.id } },
    ],
  };
}

/** Matches the pair's row only if nobody changed it since it was read. */
function unchanged(pair: Pair): Prisma.ConnectionWhereInput {
  return {
    id: pair.id,
    status: pair.status,
    requesterId: pair.requesterId,
    respondedAt: pair.respondedAt,
    withdrawnAt: pair.withdrawnAt,
  };
}
