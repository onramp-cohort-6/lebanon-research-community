import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type { EmailPreferencesResponse } from '@repo/contracts';
import type { PrismaClient } from '@repo/db';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { ownerPrisma } from './owner-prisma';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';

const DAY = 24 * 60 * 60 * 1000;

// Email consent (task-77) through the real API and Postgres, and the mailing
// service through the real queue, SMTP and Mailpit.
describe('Email preferences and the mailing service (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient;
  const run = `e${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  const addresses: string[] = [];

  const person = async (label: string, onboarded = true) => {
    const u = await prisma.user.create({
      data: {
        email: `${label}-${run}@email-test.example`,
        name: label,
        onboardedAt: onboarded ? new Date() : null,
      },
    });
    ids[label] = u.id;
    const session = await app.get(SessionService).createSession(u.id);
    cookies[label] = `${SESSION_COOKIE_NAME}=${session}`;
  };
  const as = (who: string) => {
    const server = app.getHttpServer();
    const c = cookies[who] as string;
    return {
      get: (path: string) => request(server).get(path).set('Cookie', c),
      put: (path: string) => request(server).put(path).set('Cookie', c),
      post: (path: string) => request(server).post(path).set('Cookie', c),
    };
  };
  const none = { notifications: false, clubUpdates: false, news: false };
  const prefs = async (who: string) =>
    (await as(who).get('/me/email-preferences').expect(200))
      .body as EmailPreferencesResponse;
  const save = (
    who: string,
    body: Partial<typeof none> & { source?: string },
  ) =>
    as(who)
      .put('/me/email-preferences')
      .send({ ...none, source: 'POPOVER', ...body });
  const events = (who: string) =>
    prisma.emailConsentEvent.findMany({
      where: { userId: ids[who] as string },
      orderBy: { id: 'asc' },
    });
  // Pretends the last answer was 61 days ago
  const ageAnswer = (who: string) =>
    prisma.emailPreference.update({
      where: { userId: ids[who] as string },
      data: { promptedAt: new Date(Date.now() - 61 * DAY) },
    });

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();
    for (const label of ['fresh', 'declines', 'agrees', 'dismisses', 'racer']) {
      await person(label);
    }
    await person('newcomer', false);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
    const base = process.env.MAILPIT_API_URL;
    if (base) {
      for (const address of addresses) {
        await fetch(
          `${base}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`,
          { method: 'DELETE' },
        );
      }
    }
    await prisma.$disconnect();
    await app.close();
  });

  it('starts with everything off and asks an onboarded user', async () => {
    expect(await prefs('fresh')).toEqual({ ...none, askNow: true });
  });

  it('does not ask someone who has not finished onboarding', async () => {
    expect(await prefs('newcomer')).toEqual({ ...none, askNow: false });
  });

  it('treats a popover answer with nothing ticked as a decline, for 60 days', async () => {
    const res = await save('declines', {}).expect(200);
    expect(res.body).toEqual({ ...none, askNow: false });
    expect(await events('declines')).toHaveLength(0);

    await ageAnswer('declines');
    expect((await prefs('declines')).askNow).toBe(true);
  });

  it('logs consent changes and never asks again once something was agreed', async () => {
    const res = await save('agrees', { notifications: true }).expect(200);
    expect(res.body).toEqual({ ...none, notifications: true, askNow: false });
    const row = await prisma.emailPreference.findUniqueOrThrow({
      where: { userId: ids['agrees'] as string },
    });
    expect(row.agreedAt).not.toBeNull();
    const first = await events('agrees');
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({
      category: 'NOTIFICATIONS',
      granted: true,
      source: 'POPOVER',
    });

    await save('agrees', { source: 'SETTINGS' }).expect(200);
    await ageAnswer('agrees');
    expect((await prefs('agrees')).askNow).toBe(false);
    const all = await events('agrees');
    expect(all).toHaveLength(2);
    expect(all[1]).toMatchObject({
      category: 'NOTIFICATIONS',
      granted: false,
      source: 'SETTINGS',
    });
  });

  it('remembers "Not now" and answers 204', async () => {
    await as('dismisses').post('/me/email-preferences/dismiss').expect(204);
    expect((await prefs('dismisses')).askNow).toBe(false);
    const row = await prisma.emailPreference.findUniqueOrThrow({
      where: { userId: ids['dismisses'] as string },
    });
    expect(row.promptedAt).not.toBeNull();
    expect(row.agreedAt).toBeNull();
  });

  it('keeps the consent log consistent when two saves race', async () => {
    await Promise.all([
      save('racer', { notifications: true, source: 'SETTINGS' }).expect(200),
      save('racer', { news: true, source: 'SETTINGS' }).expect(200),
    ]);
    const row = await prisma.emailPreference.findUniqueOrThrow({
      where: { userId: ids['racer'] as string },
    });
    const finalState = {
      NOTIFICATIONS: row.notifications,
      CLUB_UPDATES: row.clubUpdates,
      NEWS: row.news,
    };
    // One save won in full, the other came second and replaced it
    expect([
      { ...none, notifications: true },
      { ...none, news: true },
    ]).toContainEqual({
      notifications: row.notifications,
      clubUpdates: row.clubUpdates,
      news: row.news,
    });
    // Granted events minus revoked events equal the final state, per category
    const net: Record<string, number> = {
      NOTIFICATIONS: 0,
      CLUB_UPDATES: 0,
      NEWS: 0,
    };
    for (const e of await events('racer')) {
      net[e.category] = (net[e.category] ?? 0) + (e.granted ? 1 : -1);
    }
    expect(net).toEqual({
      NOTIFICATIONS: Number(finalState.NOTIFICATIONS),
      CLUB_UPDATES: Number(finalState.CLUB_UPDATES),
      NEWS: Number(finalState.NEWS),
    });
  });

  it('rejects a save without its source', async () => {
    await as('fresh')
      .put('/me/email-preferences')
      .send({ ...none })
      .expect(400);
  });

  it('needs a signed-in user', async () => {
    const server = app.getHttpServer();
    await request(server).get('/me/email-preferences').expect(401);
    await request(server).put('/me/email-preferences').send({}).expect(401);
    await request(server).post('/me/email-preferences/dismiss').expect(401);
  });

  describe('the mailing service', () => {
    const base = process.env.MAILPIT_API_URL;
    const find = async (address: string) => {
      const deadline = Date.now() + 10_000;
      while (Date.now() < deadline) {
        const res = await fetch(
          `${base}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`,
        );
        const body = (await res.json()) as {
          messages: { ID: string; Subject: string }[];
        };
        if (body.messages.length > 0) return body.messages;
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      return [];
    };

    it('sends the sign-in email through the queue and SMTP', async () => {
      if (!base) {
        throw new Error(
          'MAILPIT_API_URL is not set: this test reads the sent email from Mailpit (see apps/api/.env.example)',
        );
      }
      const address = `signin-${run}@email-test.example`;
      addresses.push(address);

      await request(app.getHttpServer())
        .post('/auth/magic-link')
        .send({ email: address })
        .expect(200);

      const messages = await find(address);
      expect(messages).toHaveLength(1);
      expect(messages[0]?.Subject).toBe('Create your CedarScholar account');
      const full = (await (
        await fetch(`${base}/api/v1/message/${messages[0]?.ID}`)
      ).json()) as { HTML: string };
      expect(full.HTML).toContain('/auth/verify?token=');
    }, 20_000);
  });
});
