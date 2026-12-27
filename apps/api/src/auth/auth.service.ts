import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../database/prisma.service';
import { SessionService } from './session.service';
import { RateLimitService } from './rate-limit.service';
import { MailService } from '../mail/mail.service';
import { toUserResponse, userResponseInclude } from './user-response';
import type { UserResponse } from '@repo/contracts';

const MAGIC_LINK_EXPIRY_MINUTES = 15;

// Sign-in links can be requested for any address, so both the address and the
// caller are limited: a stranger cannot flood someone's inbox or our mailer.
const LIMIT_PER_EMAIL = { limit: 3, windowSeconds: 15 * 60 };
const LIMIT_PER_IP = { limit: 20, windowSeconds: 60 * 60 };
const TOO_MANY_SIGN_INS =
  'Too many sign-in requests. Try again in a few minutes.';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessionService: SessionService,
    private readonly rateLimit: RateLimitService,
    private readonly mail: MailService,
  ) {}

  /**
   * Sends a sign-in link. Works for new addresses too: the account is created
   * when the link is used, so requesting a link never creates a user row.
   * The response is the same either way, so it reveals nothing about accounts.
   */
  async requestMagicLink(
    rawEmail: string,
    ip: string | undefined,
  ): Promise<{ success: boolean }> {
    const email = rawEmail.toLowerCase();

    await this.rateLimit.consume(
      `magic-link:email:${email}`,
      LIMIT_PER_EMAIL.limit,
      LIMIT_PER_EMAIL.windowSeconds,
      TOO_MANY_SIGN_INS,
    );
    if (ip) {
      await this.rateLimit.consume(
        `magic-link:ip:${ip}`,
        LIMIT_PER_IP.limit,
        LIMIT_PER_IP.windowSeconds,
        TOO_MANY_SIGN_INS,
      );
    }

    const user = await this.prisma.user.findUnique({ where: { email } });
    const token = crypto.randomBytes(32).toString('hex');
    const now = new Date();

    await this.prisma.$transaction([
      // Only the newest link for an address works
      this.prisma.magicLink.updateMany({
        where: { email, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      }),
      this.prisma.magicLink.create({
        data: {
          email,
          userId: user?.id ?? null,
          token,
          expiresAt: new Date(
            now.getTime() + MAGIC_LINK_EXPIRY_MINUTES * 60 * 1000,
          ),
        },
      }),
    ]);

    // The email is the whole operation here, so a queue failure must surface
    await this.mail.enqueue(
      {
        template: 'magic-link',
        to: email,
        props: {
          magicLink: `${process.env.APP_URL}/auth/verify?token=${token}`,
          userName: user?.name || undefined,
          isNewAccount: !user,
        },
      },
      { required: true },
    );

    this.logger.log(
      user
        ? `Magic link queued for user ${user.id}`
        : 'Magic link queued for a new address',
    );
    return { success: true };
  }

  /**
   * Verifies a sign-in link and starts a session. A link for a new address
   * creates the account here; the user then completes the first-visit form.
   */
  async verifyMagicLink(token: string): Promise<{
    sessionId: string;
    user: UserResponse;
  }> {
    const magicLink = await this.prisma.magicLink.findUnique({
      where: { token },
    });

    if (!magicLink) {
      throw new NotFoundException(
        'This sign-in link is not valid. Ask for a new one.',
      );
    }
    if (magicLink.usedAt) {
      throw new NotFoundException('This sign-in link has already been used');
    }
    if (magicLink.expiresAt < new Date()) {
      throw new NotFoundException('This sign-in link has expired');
    }

    // Claim the link. The usedAt condition makes this atomic, so two concurrent
    // requests with the same token cannot both create a session.
    const claimed = await this.prisma.magicLink.updateMany({
      where: { id: magicLink.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (claimed.count === 0) {
      throw new NotFoundException('This sign-in link has already been used');
    }

    // Using the link proves the address, so the account is confirmed. upsert
    // also covers an account created by another link in the meantime.
    const user = await this.prisma.user.upsert({
      where: { email: magicLink.email },
      create: { email: magicLink.email, isConfirmed: true },
      update: { isConfirmed: true },
      include: userResponseInclude,
    });

    const sessionId = await this.sessionService.createSession(user.id);
    this.logger.log(`User ${user.id} authenticated via magic link`);

    return { sessionId, user: toUserResponse(user) };
  }

  /** The signed-in user, with their primary affiliation. */
  async me(userId: string): Promise<UserResponse> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: userResponseInclude,
    });
    return toUserResponse(user);
  }

  async logout(sessionId: string): Promise<void> {
    await this.sessionService.deleteSession(sessionId);
  }
}
