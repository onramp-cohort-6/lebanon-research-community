import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@repo/db';
import type {
  ConnectionListResponse,
  ConnectionPersonResponse,
  ConnectionRequestListRequest,
  ConnectionRequestListResponse,
  ConnectionStateResponse,
} from '@repo/contracts';
import { PrismaService } from '../database/prisma.service';
import { ResearchersService } from '../researchers/researchers.service';
import {
  DECLINE_WAIT_DAYS,
  canAnswer,
  planSend,
  planWithdraw,
  sortedPair,
  type PairRow,
} from './connection-rules';

export const PAGE_SIZE = 20;
// Someone changed the pair between our read and our write: read again
const ATTEMPTS = 3;

const pairSelect = {
  id: true,
  requesterId: true,
  status: true,
  respondedAt: true,
  withdrawnAt: true,
} satisfies Prisma.ConnectionSelect;
type Pair = PairRow & { id: string };

/** Whether a conditional write found the row as it was read. */
type Outcome = 'DONE' | 'CHANGED';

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
  ) {}

  /** Connect: a new request, or accepting the one they already sent. */
  send(me: string, other: string): Promise<ConnectionStateResponse> {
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
          return this.write(pair as Pair, {
            requesterId: me,
            status: 'PENDING',
            requestedAt: now,
            respondedAt: null,
            withdrawnAt: null,
          });
        case 'HOLD':
          // Looks sent to the sender; the person who declined isn't asked again
          return this.write(pair as Pair, { withdrawnAt: null });
      }
    });
  }

  accept(me: string, other: string): Promise<ConnectionStateResponse> {
    return this.act(me, other, (pair, now) => {
      if (!canAnswer(me, pair)) {
        throw new NotFoundException('No request from this person.');
      }
      return this.answer(pair as Pair, other, 'ACCEPTED', now);
    });
  }

  decline(me: string, other: string): Promise<ConnectionStateResponse> {
    return this.act(me, other, (pair, now) => {
      if (!canAnswer(me, pair)) {
        throw new NotFoundException('No request from this person.');
      }
      return this.answer(pair as Pair, other, 'DECLINED', now);
    });
  }

  withdraw(me: string, other: string): Promise<ConnectionStateResponse> {
    return this.act(me, other, async (pair, now) => {
      const plan = planWithdraw(me, pair, now);
      if (plan === 'NOTHING_TO_WITHDRAW') {
        throw new NotFoundException('No request to withdraw.');
      }
      const p = pair as Pair;
      if (plan === 'MARK_WITHDRAWN') {
        // Kept, so withdrawing does not restart the wait
        return this.write(p, { withdrawnAt: now });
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
    page: number,
  ): Promise<ConnectionListResponse> {
    await this.researchers.assertVisible(id);
    const where = {
      status: 'ACCEPTED',
      OR: [{ userLowId: id }, { userHighId: id }],
    } satisfies Prisma.ConnectionWhereInput;
    const [rows, total] = await Promise.all([
      this.prisma.connection.findMany({
        where,
        select: { userLowId: true, userHighId: true, respondedAt: true },
        orderBy: [{ respondedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      this.prisma.connection.count({ where }),
    ]);
    const items = await this.people(
      viewerId,
      rows.map((r) => ({
        id: r.userLowId === id ? r.userHighId : r.userLowId,
        since: r.respondedAt as Date,
      })),
    );
    return { items, total, page, pageSize: PAGE_SIZE };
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
    const page = query.page ?? 1;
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
    const where = query.direction === 'SENT' ? sent : received;

    const [rows, receivedCount, sentCount] = await Promise.all([
      this.prisma.connection.findMany({
        where,
        select: { userLowId: true, userHighId: true, requestedAt: true },
        orderBy: [{ requestedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      this.prisma.connection.count({ where: received }),
      this.prisma.connection.count({ where: sent }),
    ]);
    const items = await this.people(
      me,
      rows.map((r) => ({
        id: r.userLowId === me ? r.userHighId : r.userLowId,
        since: r.requestedAt,
      })),
    );
    return {
      items,
      total: query.direction === 'SENT' ? sentCount : receivedCount,
      page,
      pageSize: PAGE_SIZE,
      counts: { received: receivedCount, sent: sentCount },
    };
  }

  // ---------------------------------------------------------------- helpers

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
      await this.prisma.connection.create({
        data: { userLowId, userHighId, requesterId: me, requestedAt: now },
      });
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
    const { count } = await this.prisma.connection.updateMany({
      where: { id: pair.id, status: 'PENDING', requesterId },
      data: { status, respondedAt: now },
    });
    if (count === 1) {
      this.logger.log(`connection ${pair.id} ${status.toLowerCase()}`);
    }
    return count === 1 ? 'DONE' : 'CHANGED';
  }

  /** Updates the pair only if it is still exactly as it was read. */
  private async write(
    pair: Pair,
    data: Prisma.ConnectionUncheckedUpdateManyInput,
  ): Promise<Outcome> {
    const { count } = await this.prisma.connection.updateMany({
      where: {
        id: pair.id,
        status: pair.status,
        requesterId: pair.requesterId,
        respondedAt: pair.respondedAt,
        withdrawnAt: pair.withdrawnAt,
      },
      data,
    });
    return count === 1 ? 'DONE' : 'CHANGED';
  }

  private async state(
    me: string,
    other: string,
  ): Promise<ConnectionStateResponse> {
    const [connectionStatus, counts] = await Promise.all([
      this.researchers.statusBetween(me, other),
      this.researchers.connectionCounts([other]),
    ]);
    return { connectionStatus, connectionCount: counts.get(other) ?? 0 };
  }

  private async people(
    viewerId: string,
    rows: { id: string; since: Date }[],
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
          mutualConnectionCount:
            r.id === viewerId ? 0 : (mutual.get(r.id) ?? 0),
        },
      ];
    });
  }
}
