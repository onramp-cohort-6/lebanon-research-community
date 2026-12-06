import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { MailService } from './mail.service';
import { MAIL_QUEUE, MAIL_JOBS, DEFAULT_MAIL_FROM } from './mail.constants';

interface SendMagicLinkJobData {
  email: string;
  magicLink: string;
  userName?: string;
  isNewAccount?: boolean;
}

// Add more job payloads to this union as you add jobs
type MailJobData = SendMagicLinkJobData;

@Processor(MAIL_QUEUE)
export class MailProcessor extends WorkerHost {
  private readonly logger = new Logger(MailProcessor.name);

  constructor(private readonly mailService: MailService) {
    super();
  }

  async process(job: Job<MailJobData>): Promise<void> {
    this.logger.log(`Processing job ${job.id} of type ${job.name}`);

    switch (job.name) {
      case MAIL_JOBS.SEND_MAGIC_LINK:
        await this.handleSendMagicLink(job.data);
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
}
