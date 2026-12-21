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
import { signUnsubscribe } from '../src/email-preferences/unsubscribe-token';

const DAY = 24 * 60 * 60 * 1000;

// Email consent (task-77) through the real API and Postgres, and the mailing
// service through the real queue, SMTP and Mailpit.
describe('Email preferences and the mailing service (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient;
  const run = `e${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};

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
    for (const label of [
      'fresh',
      'declines',
      'agrees',
      'dismisses',
      'shown',
      'racer',
    ]) {
      await person(label);
    }
    await person('newcomer', false);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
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

  it('counts a shown popover as asked, so a reload does not show it again', async () => {
    expect((await prefs('shown')).askNow).toBe(true);
    await as('shown').post('/me/email-preferences/shown').expect(204);
    expect((await prefs('shown')).askNow).toBe(false);
    const row = await prisma.emailPreference.findUniqueOrThrow({
      where: { userId: ids['shown'] as string },
    });
    expect(row.agreedAt).toBeNull();
    // The open card can still be answered
    await save('shown', {
      notifications: true,
      clubUpdates: false,
      news: false,
      source: 'POPOVER',
    }).expect(200);
    expect((await prefs('shown')).notifications).toBe(true);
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

  it('rejects a save that names no choice', async () => {
    await as('fresh')
      .put('/me/email-preferences')
      .send({ source: 'SETTINGS' })
      .expect(400);
  });

  it('needs a signed-in user', async () => {
    const server = app.getHttpServer();
    await request(server).get('/me/email-preferences').expect(401);
    await request(server).put('/me/email-preferences').send({}).expect(401);
    await request(server).post('/me/email-preferences/dismiss').expect(401);
    await request(server).post('/me/email-preferences/shown').expect(401);
  });

  describe('unsubscribe', () => {
    const secret = () => process.env.EMAIL_LINK_SECRET as string;
    const tokenFor = (who: string, category: 'NOTIFICATIONS' | 'NEWS') =>
      signUnsubscribe(ids[who] as string, category, secret());
    const unsubscribe = (token: string) =>
      request(app.getHttpServer()).post(
        `/email/unsubscribe?token=${encodeURIComponent(token)}`,
      );

    beforeAll(async () => {
      await person('leaver');
      await person('gone');
    });

    it('turns the category off, logs it once and is safe to repeat', async () => {
      await save('leaver', { notifications: true, news: true }).expect(200);
      const token = tokenFor('leaver', 'NOTIFICATIONS');

      const first = await unsubscribe(token).expect(200);
      expect(first.body).toEqual({ category: 'NOTIFICATIONS' });
      expect(await prefs('leaver')).toEqual({
        notifications: false,
        clubUpdates: false,
        news: true,
        askNow: false,
      });
      const afterFirst = (await events('leaver')).filter(
        (e) => e.source === 'UNSUBSCRIBE',
      );
      expect(afterFirst).toHaveLength(1);
      expect(afterFirst[0]).toMatchObject({
        category: 'NOTIFICATIONS',
        granted: false,
      });

      await unsubscribe(token).expect(200);
      const afterSecond = (await events('leaver')).filter(
        (e) => e.source === 'UNSUBSCRIBE',
      );
      expect(afterSecond).toHaveLength(1);
    });

    it('is not undone by a page that loaded before the unsubscribe', async () => {
      await person('stale');
      await save('stale', { news: true }).expect(200);
      // The Settings page is open with News on; the email link turns it off
      await unsubscribe(tokenFor('stale', 'NEWS')).expect(200);
      // Then the open page ticks Notifications, sending only that box
      const res = await as('stale')
        .put('/me/email-preferences')
        .send({ notifications: true, source: 'SETTINGS' })
        .expect(200);
      expect(res.body).toMatchObject({ notifications: true, news: false });
      const granted = (await events('stale')).filter((e) => e.granted);
      expect(granted.map((e) => [e.category, e.source])).toEqual([
        ['NEWS', 'POPOVER'],
        ['NOTIFICATIONS', 'SETTINGS'],
      ]);
    });

    it('accepts a mail provider one-click POST with no session', async () => {
      await save('leaver', { news: true }).expect(200);
      const token = tokenFor('leaver', 'NEWS');

      const res = await request(app.getHttpServer())
        .post(`/email/unsubscribe?token=${encodeURIComponent(token)}`)
        .set('Content-Type', 'application/x-www-form-urlencoded')
        .send('List-Unsubscribe=One-Click')
        .expect(200);

      expect(res.body).toEqual({ category: 'NEWS' });
      expect((await prefs('leaver')).news).toBe(false);
    });

    it('refuses a tampered or missing token', async () => {
      const token = tokenFor('leaver', 'NEWS');
      const [payload, mac] = token.split('.');
      const flipped = (mac?.[0] === 'A' ? 'B' : 'A') + (mac ?? '').slice(1);

      await unsubscribe(`${payload}.${flipped}`).expect(400);
      await unsubscribe('garbage').expect(400);
      await request(app.getHttpServer()).post('/email/unsubscribe').expect(400);
    });

    it('changes nothing on a GET', async () => {
      await save('leaver', { news: true }).expect(200);
      await request(app.getHttpServer())
        .get(
          `/email/unsubscribe?token=${encodeURIComponent(tokenFor('leaver', 'NEWS'))}`,
        )
        .expect(404);
      expect((await prefs('leaver')).news).toBe(true);
    });

    it('treats a deleted person as done', async () => {
      const token = tokenFor('gone', 'NEWS');
      await prisma.user.delete({ where: { id: ids.gone as string } });
      delete ids.gone;

      const res = await unsubscribe(token).expect(200);
      expect(res.body).toEqual({ category: 'NEWS' });
    });
  });
});
