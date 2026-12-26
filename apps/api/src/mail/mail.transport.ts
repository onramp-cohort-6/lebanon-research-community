import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';

export interface OutgoingMail {
  to: string;
  from: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
}

/** Production mail must travel encrypted (see the constructor). */
export function mustRequireTls(env: string | undefined = process.env.NODE_ENV) {
  return env === 'production';
}

/**
 * The one place that talks SMTP: Mailpit locally, any provider in production.
 * `send` throws on failure so the queue can retry.
 */
@Injectable()
export class MailTransport implements OnApplicationShutdown {
  private readonly logger = new Logger(MailTransport.name);
  private readonly transporter: Transporter | null;

  constructor() {
    const url = process.env.SMTP_URL;
    // Timeouts keep a stuck server from holding a worker forever
    this.transporter = url
      ? createTransport({
          url,
          // A sign-in link works as a password. In production, refuse to
          // send unless the connection is encrypted: without this, a server
          // (or an attacker) that leaves out STARTTLS gets plain text.
          // Mailpit has no TLS, so local development is exempt.
          requireTLS: mustRequireTls(),
          connectionTimeout: 10_000,
          greetingTimeout: 10_000,
          socketTimeout: 20_000,
        })
      : null;
    if (!this.transporter) {
      this.logger.warn('SMTP_URL is not set. Email sending is disabled.');
    }
  }

  async send(mail: OutgoingMail): Promise<void> {
    if (!this.transporter) {
      this.logger.warn('No SMTP transport configured, email not sent');
      throw new Error('No SMTP transport configured');
    }
    await this.transporter.sendMail(mail);
  }

  onApplicationShutdown(): void {
    this.transporter?.close();
  }
}
