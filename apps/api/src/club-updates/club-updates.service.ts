import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../database/prisma.service';
import { MailService } from '../mail/mail.service';
import { EmailPreferencesService } from '../email-preferences/email-preferences.service';
import {
  CLUB_UPDATES_JOBS,
  CLUB_UPDATES_QUEUE,
  ITEMS_PER_CLUB,
  PLAN_PAGE_SIZE,
  SUMMARY_WINDOW_MS,
  type SendJobData,
} from './club-updates.constants';
import {
  beirutDay,
  buildEmailProps,
  type ClubUpdateRow,
} from './club-updates.rules';

@Injectable()
export class ClubUpdatesService {
  private readonly logger = new Logger(ClubUpdatesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly preferences: EmailPreferencesService,
    @InjectQueue(CLUB_UPDATES_QUEUE) private readonly queue: Queue,
  ) {}

  /**
   * Queues one `send` job per person with Club updates turned on. It does no
   * per-person database work: the jobs do it, so one slow or failing person
   * retries alone. The job id holds the person and the day, so running the
   * plan twice queues each person once. Returns how many people it found.
   */
  async plan(scheduledAt: Date): Promise<number> {
    const day = beirutDay(scheduledAt);
    const until = scheduledAt.toISOString();
    const since = new Date(
      scheduledAt.getTime() - SUMMARY_WINDOW_MS,
    ).toISOString();
    let after: string | undefined;
    let total = 0;
    for (;;) {
      const page = await this.prisma.emailPreference.findMany({
        where: {
          clubUpdates: true,
          ...(after ? { userId: { gt: after } } : {}),
        },
        orderBy: { userId: 'asc' },
        take: PLAN_PAGE_SIZE,
        select: { userId: true },
      });
      if (page.length === 0) break;
      await this.queue.addBulk(
        page.map(({ userId }) => ({
          name: CLUB_UPDATES_JOBS.SEND,
          data: { userId, day, since, until } satisfies SendJobData,
          opts: { jobId: `club-updates-${userId}-${day}` },
        })),
      );
      total += page.length;
      after = page[page.length - 1]?.userId;
      if (page.length < PLAN_PAGE_SIZE) break;
    }
    return total;
  }

  /**
   * Sends one person's summary for one day, at most once. The row in
   * club_updates_email is the claim: only the run that finds it PENDING goes
   * on. Errors propagate so BullMQ retries with the same day and window.
   */
  async send(data: SendJobData): Promise<'SENT' | 'EMPTY' | 'SKIPPED'> {
    const { userId, day, since, until } = data;

    await this.prisma.$executeRaw`
      INSERT INTO "public"."club_updates_email" (user_id, day, status, updated_at)
      VALUES (${userId}::uuid, ${day}::date, 'PENDING', now())
      ON CONFLICT (user_id, day) DO NOTHING`;
    const rows = await this.prisma.$queryRaw<{ status: string }[]>`
      SELECT status FROM "public"."club_updates_email"
      WHERE user_id = ${userId}::uuid AND day = ${day}::date`;
    // No row: the person was deleted between the insert and the read
    if (rows[0]?.status !== 'PENDING') return 'SKIPPED';

    // They may have turned it off since the plan ran. Nothing was sent, so
    // the claim goes: turning it on again the same day may still send.
    if (!(await this.preferences.allows(userId, 'CLUB_UPDATES'))) {
      await this.prisma.$executeRaw`
        DELETE FROM "public"."club_updates_email"
        WHERE user_id = ${userId}::uuid AND day = ${day}::date AND status = 'PENDING'`;
      return 'SKIPPED';
    }

    const items = await this.prisma.$queryRaw<ClubUpdateRow[]>`
      SELECT * FROM app.club_updates_for(
        ${userId}::uuid, ${new Date(since)}::timestamptz,
        ${new Date(until)}::timestamptz, ${ITEMS_PER_CLUB}::int)`;
    if (items.length === 0) {
      await this.setStatus(userId, day, 'EMPTY');
      return 'EMPTY';
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, name: true },
    });
    if (!user) return 'SKIPPED';

    // Queued after the reads, outside any transaction. If the status update
    // below fails, the retry finds the row still PENDING and queues again,
    // but the mail job's id is the person and the day, so the queue keeps
    // the first one and drops the copy (for DEDUPE_KEEP_SECONDS, far longer
    // than any retry). A failed enqueue throws first, so it is retried.
    await this.mail.enqueue(
      {
        template: 'club-updates',
        to: user.email,
        props: buildEmailProps({
          name: user.name,
          day,
          appUrl: process.env.APP_URL ?? '',
          rows: items,
        }),
        unsubscribe: { userId, category: 'CLUB_UPDATES' },
      },
      { required: true, dedupeId: `club-updates-mail-${userId}-${day}` },
    );
    await this.setStatus(userId, day, 'SENT');
    this.logger.log(`club updates for ${day} queued for one person`);
    return 'SENT';
  }

  private async setStatus(
    userId: string,
    day: string,
    status: 'SENT' | 'EMPTY',
  ): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE "public"."club_updates_email"
      SET status = ${status}, updated_at = now()
      WHERE user_id = ${userId}::uuid AND day = ${day}::date AND status = 'PENDING'`;
  }
}
