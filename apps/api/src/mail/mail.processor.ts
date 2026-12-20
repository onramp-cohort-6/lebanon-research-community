import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { MembershipRole } from '@repo/db';
import { Job } from 'bullmq';
import { renderEmail } from '@repo/emails';
import { PrismaService } from '../database/prisma.service';
import { MailTransport } from './mail.transport';
import { MAIL_QUEUE, MAIL_JOBS, DEFAULT_MAIL_FROM } from './mail.constants';
import type {
  LegacyMagicLinkJobData,
  MailJob,
  SendInvitationJobData,
} from './mail.types';
import { CATEGORY_LABELS, UnsubscribeLinks } from './unsubscribe-links';

export type { SendInvitationJobData } from './mail.types';

type AnyMailJobData = MailJob | SendInvitationJobData | LegacyMagicLinkJobData;

const ROLE_IN_A_SENTENCE: Record<MembershipRole, string> = {
  ADMIN: 'an admin',
  MODERATOR: 'a moderator',
  MEMBER: 'a member',
};

@Processor(MAIL_QUEUE)
export class MailProcessor extends WorkerHost {
  private readonly logger = new Logger(MailProcessor.name);

  constructor(
    private readonly transport: MailTransport,
    private readonly links: UnsubscribeLinks,
    private readonly prisma: PrismaService,
  ) {
    super();
  }

  /** Errors propagate on purpose: BullMQ retries the job with backoff. */
  async process(job: Job<AnyMailJobData>): Promise<void> {
    switch (job.name) {
      case MAIL_JOBS.SEND_EMAIL:
        return this.send(job.id, job.data as MailJob);
      case MAIL_JOBS.SEND_INVITATION:
        return this.sendInvitation(job.id, job.data as SendInvitationJobData);
      case MAIL_JOBS.LEGACY_SEND_MAGIC_LINK: {
        const old = job.data as LegacyMagicLinkJobData;
        return this.send(job.id, {
          template: 'magic-link',
          to: old.email,
          props: {
            magicLink: old.magicLink,
            userName: old.userName,
            isNewAccount: old.isNewAccount,
          },
        });
      }
      default:
        this.logger.warn(`Unknown job type: ${job.name}`);
    }
  }

  private async send(jobId: string | undefined, data: MailJob): Promise<void> {
    const { template, to, props, unsubscribe } = data;
    const links = unsubscribe
      ? this.links.build(unsubscribe.userId, unsubscribe.category)
      : null;
    const { subject, html, text } = await renderEmail(
      template,
      props,
      unsubscribe && links
        ? {
            unsubscribe: {
              unsubscribeUrl: links.pageUrl,
              settingsUrl: `${process.env.APP_URL}/settings`,
              categoryLabel: CATEGORY_LABELS[unsubscribe.category],
            },
          }
        : undefined,
    );
    await this.transport.send({
      to,
      from: process.env.MAIL_FROM || DEFAULT_MAIL_FROM,
      subject,
      html,
      text,
      // RFC 8058: lets a mail app unsubscribe with one POST, no page
      headers: links
        ? {
            'List-Unsubscribe': `<${links.oneClickUrl}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          }
        : undefined,
    });
    this.logger.log(`Job ${jobId} (${template}) sent`);
  }

  /**
   * Reads the invitation as the admin who sent it. It is not found once it was
   * withdrawn, replaced, used or expired: then there is nothing left to send.
   * Nor when that person is no longer an admin of the club, and then the
   * invitation is still listed as open, so the log says that no email went out.
   */
  private async sendInvitation(
    jobId: string | undefined,
    data: SendInvitationJobData,
  ): Promise<void> {
    const { workspaceId, invitedById, invitationId, token } = data;
    const invitation = await this.prisma.forWorkspace(
      workspaceId,
      invitedById,
      (tx) =>
        tx.invitation.findFirst({
          where: {
            id: invitationId,
            acceptedAt: null,
            expiresAt: { gt: new Date() },
          },
          select: {
            email: true,
            role: true,
            expiresAt: true,
            user: { select: { name: true, email: true } },
            invitedBy: { select: { name: true } },
            workspace: { select: { name: true } },
          },
        }),
    );
    const to = invitation?.user?.email ?? invitation?.email;
    if (!invitation || !to) {
      this.logger.warn(
        `No email sent for invitation ${invitationId} of workspace ${workspaceId}: it is no longer open, or user ${invitedById} is no longer an admin`,
      );
      return;
    }

    // An invitation is not a consented email: no unsubscribe footer
    await this.send(jobId, {
      template: 'invitation',
      to,
      props: {
        userName: invitation.user?.name ?? undefined,
        inviterName: invitation.invitedBy?.name || 'An admin',
        clubName: invitation.workspace.name,
        role: ROLE_IN_A_SENTENCE[invitation.role],
        acceptUrl: `${process.env.APP_URL}/invitations/accept?token=${token}`,
        email: to,
        until: invitation.expiresAt.toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'Asia/Beirut',
        }),
      },
    });
    this.logger.log(`Invitation ${invitationId} sent`);
  }

  /**
   * Failed jobs stay in Redis for a week as the dead-letter list. This line,
   * logged once when the retries run out, is what an alert watches for.
   */
  @OnWorkerEvent('failed')
  onFailed(job: Job<AnyMailJobData> | undefined, error: Error): void {
    if (!job) return;
    if (job.attemptsMade < (job.opts.attempts ?? 1)) return;
    const what = 'template' in job.data ? job.data.template : job.name;
    this.logger.error(
      `mail job ${job.id} (${what}) failed for good: ${error.message}`,
    );
  }
}
