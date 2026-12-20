import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { MembershipRole } from '@repo/db';
import { Job } from 'bullmq';
import { PrismaService } from '../database/prisma.service';
import { MailService } from './mail.service';
import { MAIL_QUEUE, MAIL_JOBS, DEFAULT_MAIL_FROM } from './mail.constants';

interface SendMagicLinkJobData {
  email: string;
  magicLink: string;
  userName?: string;
  isNewAccount?: boolean;
}

/**
 * A job about a club carries its workspaceId, and the worker reads the rest
 * inside that club's scope. Only the token travels here: the database keeps
 * just its hash.
 */
export interface SendInvitationJobData {
  workspaceId: string;
  invitedById: string;
  invitationId: string;
  token: string;
}

const ROLE_IN_A_SENTENCE: Record<MembershipRole, string> = {
  ADMIN: 'an admin',
  MODERATOR: 'a moderator',
  MEMBER: 'a member',
};

// Add more job payloads to this union as you add jobs
type MailJobData = SendMagicLinkJobData | SendInvitationJobData;

@Processor(MAIL_QUEUE)
export class MailProcessor extends WorkerHost {
  private readonly logger = new Logger(MailProcessor.name);

  constructor(
    private readonly mailService: MailService,
    private readonly prisma: PrismaService,
  ) {
    super();
  }

  async process(job: Job<MailJobData>): Promise<void> {
    this.logger.log(`Processing job ${job.id} of type ${job.name}`);

    switch (job.name) {
      case MAIL_JOBS.SEND_MAGIC_LINK:
        await this.handleSendMagicLink(job.data as SendMagicLinkJobData);
        break;
      case MAIL_JOBS.SEND_INVITATION:
        await this.handleSendInvitation(job.data as SendInvitationJobData);
        break;
      default:
        this.logger.warn(`Unknown job type: ${job.name}`);
    }
  }

  private async handleSendMagicLink(data: SendMagicLinkJobData): Promise<void> {
    const { email, magicLink, userName, isNewAccount } = data;

    const greeting = userName ? `Hello ${userName},` : 'Hello,';
    const intro = isNewAccount
      ? 'Welcome to CedarScholar, the research community of Lebanon and its diaspora. Open this link to create your account:'
      : 'Open this link to sign in to CedarScholar:';
    const text = `${greeting}\n\n${intro}\n\n${magicLink}\n\nThe link works once and expires in 15 minutes.\n\nIf you did not ask for it, ignore this email and nothing will happen.`;

    const success = await this.mailService.sendEmail({
      to: email,
      from: process.env.MAIL_FROM || DEFAULT_MAIL_FROM,
      subject: isNewAccount
        ? 'Create your CedarScholar account'
        : 'Sign in to CedarScholar',
      text,
    });

    if (success) {
      this.logger.log(`Magic link email sent successfully to ${email}`);
    } else {
      this.logger.error(`Failed to send magic link email to ${email}`);
      throw new Error(`Failed to send email to ${email}`);
    }
  }

  /**
   * Reads the invitation as the admin who sent it. It is not found once it was
   * withdrawn, replaced, used or expired: then there is nothing left to send.
   * Nor when that person is no longer an admin of the club, and then the
   * invitation is still listed as open, so the log says that no email went out.
   */
  private async handleSendInvitation(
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

    const club = invitation.workspace.name;
    const name = invitation.user?.name;
    const until = invitation.expiresAt.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Asia/Beirut',
    });
    const success = await this.mailService.sendEmail({
      to,
      from: process.env.MAIL_FROM || DEFAULT_MAIL_FROM,
      subject: `You are invited to join ${club} on CedarScholar`,
      text: [
        name ? `Hello ${name},` : 'Hello,',
        `${invitation.invitedBy?.name || 'An admin'} invited you to join ${club} as ${ROLE_IN_A_SENTENCE[invitation.role]}. Open this link to accept:`,
        `${process.env.APP_URL}/invitations/accept?token=${token}`,
        `Sign in with this email address (${to}); if you are new to CedarScholar, signing in creates your account. The link works once, until ${until}.`,
        'If you do not want to join, ignore this email and nothing will happen.',
      ].join('\n\n'),
    });
    if (!success) throw new Error(`Failed to send invitation ${invitationId}`);
    this.logger.log(`Invitation ${invitationId} sent`);
  }
}
