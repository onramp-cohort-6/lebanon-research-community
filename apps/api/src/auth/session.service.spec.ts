import { Test, TestingModule } from '@nestjs/testing';
import { SessionService } from './session.service';
import { SESSION_TTL_SECONDS } from './session.constants';
import { PrismaService } from '../database/prisma.service';

// The arguments of a mock's first call; fails the test when it was not called
const firstCall = <A extends unknown[]>(fn: jest.Mock<unknown, A>): A => {
  const call = fn.mock.calls[0];
  if (!call) throw new Error('Expected the mock to have been called');
  return call;
};

describe('SessionService', () => {
  let service: SessionService;

  const prisma = {
    session: {
      create: jest.fn<Promise<unknown>, [unknown]>(),
      findUnique: jest.fn<Promise<unknown>, [unknown]>(),
      deleteMany: jest.fn<Promise<unknown>, [unknown]>(),
    },
    user: { findUnique: jest.fn<Promise<unknown>, [unknown]>() },
  };
  const redis = {
    get: jest.fn<Promise<string | null>, [string]>(),
    setex: jest.fn<Promise<string>, [string, number, string]>(),
    del: jest.fn<Promise<number>, [string]>(),
    quit: jest.fn<Promise<string>, []>(),
  };

  const user = { id: 'user-1', email: 'user@example.com' };
  const sessionId = 'a'.repeat(64);
  const key = `session:${sessionId}`;
  const minute = 60_000;

  beforeEach(async () => {
    jest.resetAllMocks();
    prisma.session.create.mockResolvedValue({});
    prisma.session.deleteMany.mockResolvedValue({ count: 1 });
    prisma.user.findUnique.mockResolvedValue(user);
    redis.setex.mockResolvedValue('OK');
    redis.del.mockResolvedValue(1);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SessionService,
        { provide: PrismaService, useValue: prisma },
        { provide: 'REDIS_CLIENT', useValue: redis },
      ],
    }).compile();

    service = module.get(SessionService);
  });

  it('createSession stores the row for 7 days, caches it and returns the id', async () => {
    const before = Date.now();
    const id = await service.createSession(user.id);

    expect(id).toMatch(/^[0-9a-f]{64}$/);

    const data = (
      firstCall(prisma.session.create)[0] as {
        data: { id: string; userId: string; expiresAt: Date };
      }
    ).data;
    expect(data.id).toBe(id);
    expect(data.userId).toBe(user.id);
    const expectedMs = before + SESSION_TTL_SECONDS * 1000;
    expect(Math.abs(data.expiresAt.getTime() - expectedMs)).toBeLessThan(5000);

    const [cacheKey, ttl, value] = firstCall(redis.setex);
    expect(cacheKey).toBe(`session:${id}`);
    expect(ttl).toBe(SESSION_TTL_SECONDS);
    expect(JSON.parse(value)).toMatchObject({ userId: user.id });
  });

  it('validateSession returns the user for a cached, unexpired session without reading the session table', async () => {
    redis.get.mockResolvedValue(
      JSON.stringify({
        userId: user.id,
        expiresAt: new Date(Date.now() + minute),
      }),
    );

    await expect(service.validateSession(sessionId)).resolves.toBe(user);
    expect(redis.get).toHaveBeenCalledWith(key);
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: user.id },
    });
    expect(prisma.session.findUnique).not.toHaveBeenCalled();
  });

  it('validateSession rejects a cached session that has expired and deletes it', async () => {
    redis.get.mockResolvedValue(
      JSON.stringify({
        userId: user.id,
        expiresAt: new Date(Date.now() - minute),
      }),
    );

    await expect(service.validateSession(sessionId)).resolves.toBeNull();
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({
      where: { id: sessionId },
    });
    expect(redis.del).toHaveBeenCalledWith(key);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('validateSession rejects an expired row after a cache miss and deletes it', async () => {
    redis.get.mockResolvedValue(null);
    prisma.session.findUnique.mockResolvedValue({
      id: sessionId,
      userId: user.id,
      expiresAt: new Date(Date.now() - minute),
      user,
    });

    await expect(service.validateSession(sessionId)).resolves.toBeNull();
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({
      where: { id: sessionId },
    });
    expect(redis.del).toHaveBeenCalledWith(key);
    expect(redis.setex).not.toHaveBeenCalled();
  });

  it('validateSession returns the row user after a cache miss and re-caches it for the remaining time', async () => {
    const remainingSeconds = 3600;
    redis.get.mockResolvedValue(null);
    prisma.session.findUnique.mockResolvedValue({
      id: sessionId,
      userId: user.id,
      expiresAt: new Date(Date.now() + remainingSeconds * 1000),
      user,
    });

    await expect(service.validateSession(sessionId)).resolves.toBe(user);

    expect(redis.setex).toHaveBeenCalledTimes(1);
    const [cacheKey, ttl] = firstCall(redis.setex);
    expect(cacheKey).toBe(key);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(remainingSeconds);
    expect(prisma.session.deleteMany).not.toHaveBeenCalled();
  });

  it('validateSession returns null and deletes nothing when no session exists', async () => {
    redis.get.mockResolvedValue(null);
    prisma.session.findUnique.mockResolvedValue(null);

    await expect(service.validateSession(sessionId)).resolves.toBeNull();
    expect(prisma.session.deleteMany).not.toHaveBeenCalled();
    expect(redis.del).not.toHaveBeenCalled();
  });

  it('deleteSession removes the row and the cache key', async () => {
    await service.deleteSession(sessionId);

    expect(prisma.session.deleteMany).toHaveBeenCalledWith({
      where: { id: sessionId },
    });
    expect(redis.del).toHaveBeenCalledWith(key);
  });
});
