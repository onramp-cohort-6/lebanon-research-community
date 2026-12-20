import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import type {
  NotificationKind,
  NotificationListResponse,
} from '@repo/contracts';
import type { Prisma } from '@repo/db';
import { PrismaService } from '../database/prisma.service';
import {
  NOTIFICATIONS_JOBS,
  NOTIFICATIONS_QUEUE,
  type NotificationEmailJob,
} from './notifications.constants';

const DISPATCH_TIMEOUT_MS = 5_000;
const LIST_SIZE = 30;
const MAX_TEXT = 300;

/** What `create` needs from a transaction: forWorkspace's and forUser's both fit. */
export type NotificationTx = Pick<Prisma.TransactionClient, '$queryRaw'>;

export interface NotificationInput {
  userId: string;
  /** The club it belongs to; null for connections and achievements. */
  workspaceId: string | null;
  kind: NotificationKind;
  /** A plain sentence with public facts only. */
  text: string;
  /** An in-app path. */
  href: string;
  /** Same key, same notification: a re-run adds nothing. */
  key: string;
  /** Also send an email, if the person agreed to them. */
  email: boolean;
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`queue did not answer within ${ms} ms`)),
      ms,
    );
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

const truncate = (text: string) =>
  text.length <= MAX_TEXT ? text : `${text.slice(0, MAX_TEXT - 1)}…`;

/**
 * The bell. A notification is written in the transaction of the action that
 * causes it (`create`), so the two commit or roll back together and nothing is
 * lost when Redis is down. Its email is queued after the commit (`dispatch`);
 * the sweeper re-queues any email the queue missed.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(NOTIFICATIONS_QUEUE) private readonly queue: Queue,
  ) {}

  /**
   * Writes one notification through app.notify, inside the caller's
   * transaction (forWorkspace, forUser or $transaction). Returns its id, or
   * null when the key already existed. Never calls mail or Redis.
   */
  async create(
    tx: NotificationTx,
    input: NotificationInput,
  ): Promise<string | null> {
    const rows = await tx.$queryRaw<{ id: string | null }[]>`
      SELECT app.notify(
        ${input.userId}::uuid, ${input.workspaceId}::uuid, ${input.kind}::text,
        ${truncate(input.text)}::text, ${input.href}::text, ${input.key}::text,
        ${input.email}::boolean) AS id`;
    return rows[0]?.id ?? null;
  }

  /**
   * After the commit: queues the email job of each new notification. A failure
   * is logged and swallowed, because the row says PENDING and the sweeper
   * queues it again.
   */
  async dispatch(
    ids: (string | null)[],
    workspaceId: string | null,
  ): Promise<void> {
    for (const id of ids) {
      if (!id) continue;
      const job: NotificationEmailJob = { notificationId: id, workspaceId };
      try {
        await withTimeout(
          this.queue.add(NOTIFICATIONS_JOBS.EMAIL, job, {
            jobId: `notification-email-${id}`,
          }),
          DISPATCH_TIMEOUT_MS,
        );
      } catch (error) {
        this.logger.error(
          `Could not queue the email of notification ${id}, the sweeper will: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }
  }

  /** The caller's newest notifications, through RLS (a club they left is hidden). */
  list(userId: string): Promise<NotificationListResponse> {
    return this.prisma.forUser(userId, async (tx) => {
      const [rows, unreadCount] = await Promise.all([
        tx.notification.findMany({
          where: { userId },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: LIST_SIZE,
          select: {
            id: true,
            kind: true,
            text: true,
            href: true,
            read: true,
            createdAt: true,
          },
        }),
        tx.notification.count({ where: { userId, read: false } }),
      ]);
      return {
        notifications: rows.map((row) => ({
          ...row,
          kind: row.kind as NotificationKind,
          createdAt: row.createdAt.toISOString(),
        })),
        unreadCount,
      };
    });
  }

  async markAllRead(userId: string): Promise<void> {
    await this.prisma.forUser(userId, (tx) =>
      tx.notification.updateMany({
        where: { userId, read: false },
        data: { read: true },
      }),
    );
  }
}
