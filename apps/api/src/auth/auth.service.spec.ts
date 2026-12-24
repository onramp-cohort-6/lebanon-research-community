import { HttpException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { SessionService } from './session.service';
import { RateLimitService } from './rate-limit.service';
import { PrismaService } from '../database/prisma.service';
import { MailService } from '../mail/mail.service';

// The first argument of a mock's first call, for partial matching
const firstArg = (fn: jest.Mock): unknown =>
  (fn.mock.calls as unknown[][])[0]?.[0];

describe('AuthService', () => {
  let service: AuthService;
  const prisma = {
    $transaction: jest.fn(),
    user: { findUnique: jest.fn(), upsert: jest.fn() },
    magicLink: {
      findUnique: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
    },
  };
  const sessionService = { createSession: jest.fn() };
  const rateLimit = { consume: jest.fn() };
  const mail = { enqueue: jest.fn() };

  const user = {
    id: 'user-1',
    email: 'user@example.com',
    name: 'User',
    isConfirmed: true,
    isPlatformAdmin: false,
    onboardedAt: new Date('2026-12-01'),
    affiliations: [],
    interests: [],
  };
  const magicLink = {
    id: 'link-1',
    email: user.email,
    userId: user.id,
    usedAt: null,
    expiresAt: new Date(Date.now() + 60_000),
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    prisma.$transaction.mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: SessionService, useValue: sessionService },
        { provide: RateLimitService, useValue: rateLimit },
        { provide: MailService, useValue: mail },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('requestMagicLink', () => {
    it('sends a link to a new address without creating an account', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.requestMagicLink('New@Example.com', '10.0.0.1'),
      ).resolves.toEqual({ success: true });

      expect(firstArg(prisma.magicLink.create)).toMatchObject({
        data: { email: 'new@example.com', userId: null },
      });
      expect(prisma.user.upsert).not.toHaveBeenCalled();
      expect(mail.enqueue).toHaveBeenCalledWith(
        expect.objectContaining({
          template: 'magic-link',
          to: 'new@example.com',
          props: expect.objectContaining({ isNewAccount: true }) as object,
        }),
        { required: true },
      );
    });

    it('links the request to an existing account', async () => {
      prisma.user.findUnique.mockResolvedValue(user);

      await service.requestMagicLink(user.email, '10.0.0.1');

      expect(firstArg(prisma.magicLink.create)).toMatchObject({
        data: { userId: user.id },
      });
      expect(mail.enqueue).toHaveBeenCalledWith(
        expect.objectContaining({
          props: expect.objectContaining({
            isNewAccount: false,
            userName: 'User',
          }) as object,
        }),
        { required: true },
      );
    });

    it('limits requests per address and per caller', async () => {
      prisma.user.findUnique.mockResolvedValue(user);

      await service.requestMagicLink(user.email, '10.0.0.1');

      expect(rateLimit.consume).toHaveBeenCalledWith(
        `magic-link:email:${user.email}`,
        3,
        900,
        expect.stringContaining('sign-in'),
      );
      expect(rateLimit.consume).toHaveBeenCalledWith(
        'magic-link:ip:10.0.0.1',
        20,
        3600,
        expect.stringContaining('sign-in'),
      );
    });

    it('sends nothing once the limit is reached', async () => {
      rateLimit.consume.mockRejectedValue(new HttpException('Too many', 429));

      await expect(
        service.requestMagicLink(user.email, '10.0.0.1'),
      ).rejects.toBeInstanceOf(HttpException);
      expect(prisma.magicLink.create).not.toHaveBeenCalled();
      expect(mail.enqueue).not.toHaveBeenCalled();
    });
  });

  describe('verifyMagicLink', () => {
    it('creates or confirms the account and starts a session', async () => {
      prisma.magicLink.findUnique.mockResolvedValue({
        ...magicLink,
        userId: null,
      });
      prisma.magicLink.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.upsert.mockResolvedValue({ ...user, onboardedAt: null });
      sessionService.createSession.mockResolvedValue('session-1');

      const result = await service.verifyMagicLink('token');

      expect(prisma.user.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { email: user.email },
          create: { email: user.email, isConfirmed: true },
        }),
      );
      expect(result).toMatchObject({
        sessionId: 'session-1',
        user: { id: user.id, onboarded: false },
      });
    });

    it.each([
      ['unknown', null],
      ['used', { ...magicLink, usedAt: new Date() }],
      ['expired', { ...magicLink, expiresAt: new Date(0) }],
    ])('rejects an %s link', async (_label, link) => {
      prisma.magicLink.findUnique.mockResolvedValue(link);

      await expect(service.verifyMagicLink('token')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(sessionService.createSession).not.toHaveBeenCalled();
    });

    it('rejects when a concurrent request claims the link first', async () => {
      prisma.magicLink.findUnique.mockResolvedValue(magicLink);
      prisma.magicLink.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.verifyMagicLink('token')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(prisma.user.upsert).not.toHaveBeenCalled();
      expect(sessionService.createSession).not.toHaveBeenCalled();
    });
  });
});
