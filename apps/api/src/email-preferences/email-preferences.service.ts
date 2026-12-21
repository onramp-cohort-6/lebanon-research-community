import { BadRequestException, Injectable } from '@nestjs/common';
import type {
  EmailCategory,
  EmailPreferencesResponse,
  EmailPreferencesUpdateRequest,
} from '@repo/contracts';
import { PrismaService } from '../database/prisma.service';
import { UnsubscribeLinks } from '../mail/unsubscribe-links';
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
  constructor(
    private readonly prisma: PrismaService,
    private readonly links: UnsubscribeLinks,
  ) {}

  /** The signed links for one email: the web page and the one-click endpoint. */
  unsubscribeLinks(
    userId: string,
    category: EmailCategory,
  ): { pageUrl: string; oneClickUrl: string } {
    return this.links.build(userId, category);
  }

  /**
   * Turns one category off for the person the token names, and logs it as a
   * revocation. A second click, or a person who is gone, changes nothing and
   * still succeeds: the link did its job.
   */
  async unsubscribe(token: string): Promise<{ category: EmailCategory }> {
    const verified = this.links.verify(token);
    if (!verified) {
      throw new BadRequestException('This unsubscribe link is not valid.');
    }
    const { userId, category } = verified;
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      // Inserted only for a user that exists, so a deleted user is no error
      await tx.$executeRaw`
        INSERT INTO "public"."email_preference" (user_id, updated_at)
        SELECT id, ${now} FROM "public"."user_account"
        WHERE id = ${userId}::uuid
        ON CONFLICT (user_id) DO NOTHING`;
      const rows = await tx.$queryRaw<LockedRow[]>`
        SELECT notifications, club_updates, news, agreed_at, prompted_at
        FROM "public"."email_preference"
        WHERE user_id = ${userId}::uuid
        FOR UPDATE`;
      const locked = rows[0];
      if (!locked) return;

      const isOn =
        category === 'NOTIFICATIONS'
          ? locked.notifications
          : category === 'CLUB_UPDATES'
            ? locked.club_updates
            : locked.news;
      if (!isOn) return;

      await tx.emailPreference.update({
        where: { userId },
        data: {
          notifications: category === 'NOTIFICATIONS' ? false : undefined,
          clubUpdates: category === 'CLUB_UPDATES' ? false : undefined,
          news: category === 'NEWS' ? false : undefined,
        },
      });
      await tx.emailConsentEvent.create({
        data: { userId, category, granted: false, source: 'UNSUBSCRIBE' },
      });
    });
    return { category };
  }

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
   * Saves the choices named in the body and logs each change as proof of
   * consent. A choice left out keeps its saved value, read under the lock, so
   * a stale page cannot undo an unsubscribe. The row is locked first, so two
   * saves at once log their changes against the right "before" and the log
   * always adds up to the final state.
   */
  async update(
    userId: string,
    body: EmailPreferencesUpdateRequest,
  ): Promise<EmailPreferencesResponse> {
    const now = new Date();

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

      const after: Choices = {
        notifications: body.notifications ?? before.notifications,
        clubUpdates: body.clubUpdates ?? before.clubUpdates,
        news: body.news ?? before.news,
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

  /**
   * The popover was shown or answered "Not now": it waits 60 days from now.
   */
  async markPrompted(userId: string): Promise<void> {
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
