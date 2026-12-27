import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { PrismaService } from '../src/database/prisma.service';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import type { AchievementResponse } from '@repo/contracts';
import { ownerPrisma } from './owner-prisma';

// The world the achievement API tests share (task-12): the real app and
// Postgres (needs `npm run services:init` and the migrations applied), two
// institutions with units, researchers, and admins of an institution or a
// unit. Each run makes its own rows and deletes them at the end.
export async function achievementWorld() {
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app: INestApplication<App> = moduleFixture.createNestApplication();
  setupApp(app);
  await app.init();
  const prisma = app.get(PrismaService);
  const run = Date.now().toString(36);
  const ids = { users: [] as string[], orgs: [] as string[] };
  const cookies: Record<string, string> = {};

  const user = async (label: string) => {
    const created = await prisma.user.create({
      data: { email: `${label}-${run}@achievement-test.example`, name: label },
    });
    ids.users.push(created.id);
    const session = await app.get(SessionService).createSession(created.id);
    cookies[label] = `${SESSION_COOKIE_NAME}=${session}`;
    return created.id;
  };
  const organization = async (label: string, status = 'ACTIVE') => {
    const created = await prisma.organization.create({
      data: {
        name: `Test ${label} ${run}`,
        shortName: label,
        kind: 'UNIVERSITY',
        status: status as 'ACTIVE',
      },
    });
    ids.orgs.push(created.id);
    return created.id;
  };
  const unit = async (organizationId: string, name: string) =>
    (
      await prisma.organizationUnit.create({
        data: { organizationId, kind: 'DEPARTMENT', name },
      })
    ).id;

  const as = (who: string) => {
    const server = app.getHttpServer();
    const c = cookies[who] as string;
    return {
      get: (path: string) => request(server).get(path).set('Cookie', c),
      post: (path: string, body?: object) =>
        request(server).post(path).set('Cookie', c).send(body),
      patch: (path: string, body?: object) =>
        request(server).patch(path).set('Cookie', c).send(body),
      delete: (path: string) => request(server).delete(path).set('Cookie', c),
    };
  };
  const entry = {
    type: 'PUBLICATION',
    title: 'Graph search for course data',
    year: 2025,
  };
  const log = async (who: string, extra: object = {}) =>
    (
      await as(who)
        .post('/achievements', { ...entry, ...extra })
        .expect(201)
    ).body as AchievementResponse;

  const aub = await organization('AUB');
  const lau = await organization('LAU');
  const cs = await unit(aub, 'Computer Science');
  const physics = await unit(aub, 'Physics');
  const lauUnit = await unit(lau, 'Biology');
  const people = {
    layla: await user('layla'), // a researcher
    omar: await user('omar'), // another researcher
    aubadmin: await user('aubadmin'), // the whole of AUB
    csadmin: await user('csadmin'), // AUB's CS department only
    lauadmin: await user('lauadmin'), // the whole of LAU
  };
  await prisma.organizationAdmin.createMany({
    data: [
      { organizationId: aub, userId: people.aubadmin },
      { organizationId: aub, userId: people.csadmin, unitId: cs },
      { organizationId: lau, userId: people.lauadmin },
    ],
  });

  const close = async () => {
    await ownerPrisma().auditLog.deleteMany({
      where: { actorId: { in: ids.users } },
    });
    await prisma.achievement.deleteMany({
      where: { userId: { in: ids.users } },
    });
    // Together: an institution that still exists may not lose its last admin
    await prisma.$transaction([
      prisma.user.deleteMany({ where: { id: { in: ids.users } } }),
      prisma.organizationUnit.deleteMany({
        where: { organizationId: { in: ids.orgs } },
      }),
      prisma.organization.deleteMany({ where: { id: { in: ids.orgs } } }),
    ]);
    await app.close();
    await ownerPrisma().$disconnect();
  };

  return {
    app,
    prisma,
    run,
    as,
    log,
    entry,
    organization,
    people,
    org: { aub, lau, cs, physics, lauUnit },
    close,
  };
}

export type AchievementWorld = Awaited<ReturnType<typeof achievementWorld>>;
