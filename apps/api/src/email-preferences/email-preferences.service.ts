import { Injectable } from '@nestjs/common';
import type {
  EmailCategory,
  EmailPreferencesResponse,
  EmailPreferencesUpdateRequest,
} from '@repo/contracts';
import { PrismaService } from '../database/prisma.service';
import { consentChanges, shouldAsk, type Choices } from './email-rules';

interface LockedRow {
  notifications: boolean;
  club_updates: boolean;
  news: boolean;
  agreed_at: Date | null;
  prompted_at: Date | null;
}

@Injectable()
export class EmailPreferencesService {
  constructor(private readonly prisma: PrismaService) {}

  async get(userId: string): Promise<EmailPreferencesResponse> {
    const [row, user] = await Promise.all([
      this.prisma.emailPreference.findUnique({ where: { userId } }),
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { onboardedAt: true },
      }),
    ]);
    return {
      notifications: row?.notifications ?? false,
      clubUpdates: row?.clubUpdates ?? false,
      news: row?.news ?? false,
      askNow: shouldAsk(
        {
          onboarded: user.onboardedAt !== null,
          agreedAt: row?.agreedAt ?? null,
          promptedAt: row?.promptedAt ?? null,
        },
        new Date(),
      ),
    };
  }

  /**
   * Saves the full set of choices and logs each change as proof of consent.
   * The row is locked first, so two saves at once log their changes against
   * the right "before" and the log always adds up to the final state.
   */
  async update(
    userId: string,
    body: EmailPreferencesUpdateRequest,
  ): Promise<EmailPreferencesResponse> {
    const now = new Date();
    const after: Choices = {
      notifications: body.notifications,
      clubUpdates: body.clubUpdates,
      news: body.news,
    };

    return this.prisma.$transaction(async (tx) => {
      // Raw because Prisma's upsert can fail with a unique violation when two
      // first saves run at once; ON CONFLICT cannot
      await tx.$executeRaw`
        INSERT INTO "public"."email_preference" (user_id, updated_at)
        VALUES (${userId}::uuid, ${now})
        ON CONFLICT (user_id) DO NOTHING`;
      const rows = await tx.$queryRaw<LockedRow[]>`
        SELECT notifications, club_updates, news, agreed_at, prompted_at
        FROM "public"."email_preference"
        WHERE user_id = ${userId}::uuid
        FOR UPDATE`;
      const locked = rows[0];
      if (!locked) throw new Error('email preference row missing after upsert');
      const before: Choices = {
        notifications: locked.notifications,
        clubUpdates: locked.club_updates,
        news: locked.news,
      };

      const changes = consentChanges(before, after);
      if (changes.length > 0) {
        await tx.emailConsentEvent.createMany({
          data: changes.map((c) => ({
            userId,
            category: c.category,
            granted: c.granted,
            source: body.source,
          })),
        });
      }

      const anyTrue = after.notifications || after.clubUpdates || after.news;
      const agreedAt = locked.agreed_at ?? (anyTrue ? now : null);
      const promptedAt = body.source === 'POPOVER' ? now : locked.prompted_at;
      await tx.emailPreference.update({
        where: { userId },
        data: { ...after, agreedAt, promptedAt },
      });

      const user = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: { onboardedAt: true },
      });
      return {
        ...after,
        askNow: shouldAsk(
          {
            onboarded: user.onboardedAt !== null,
            agreedAt,
            promptedAt,
          },
          now,
        ),
      };
    });
  }

  /** The popover's "Not now": remember the answer so it waits 60 days. */
  async dismiss(userId: string): Promise<void> {
    const now = new Date();
    // Raw for the same reason as in update: a double click must not fail
    await this.prisma.$executeRaw`
      INSERT INTO "public"."email_preference" (user_id, prompted_at, updated_at)
      VALUES (${userId}::uuid, ${now}, ${now})
      ON CONFLICT (user_id)
      DO UPDATE SET prompted_at = ${now}, updated_at = ${now}`;
  }

  /** For senders (task-52, task-78): false when the person never opted in. */
  async allows(userId: string, category: EmailCategory): Promise<boolean> {
    const row = await this.prisma.emailPreference.findUnique({
      where: { userId },
    });
    if (!row) return false;
    switch (category) {
      case 'NOTIFICATIONS':
        return row.notifications;
      case 'CLUB_UPDATES':
        return row.clubUpdates;
      case 'NEWS':
        return row.news;
    }
  }
}
