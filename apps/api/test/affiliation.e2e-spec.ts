import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type { UserResponse } from '@repo/contracts';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { PrismaService } from '../src/database/prisma.service';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';

// Choosing, changing and removing the primary affiliation (task-94), through
// the real API
describe('Affiliation (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const run = Date.now().toString(36);
  const orgIds: string[] = [];
  let userId: string;
  let cookie: string;
  let first: string;
  let second: string;
  let pending: string;

  const organization = async (label: string, status: 'ACTIVE' | 'PENDING') => {
    const created = await prisma.organization.create({
      data: {
        name: `Affiliation ${label} ${run}`,
        shortName: label,
        kind: 'UNIVERSITY',
        status,
      },
    });
    orgIds.push(created.id);
    return created.id;
  };
  const save = (body: object) =>
    request(app.getHttpServer())
      .patch('/me')
      .set('Cookie', cookie)
      .send({ name: 'Layla Haddad', isAbroad: false, ...body });
  const saved = async (body: object) =>
    ((await save(body).expect(200)).body as UserResponse).primaryAffiliation;
  const affiliations = async () =>
    (
      await prisma.affiliation.findMany({
        where: { userId },
        orderBy: { createdAt: 'asc' },
      })
    ).map(({ organizationId, title, isPrimary }) => ({
      organizationId,
      title,
      isPrimary,
    }));

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    userId = (
      await prisma.user.create({
        data: {
          email: `layla-${run}@affiliation-test.example`,
          name: 'Layla Haddad',
          onboardedAt: new Date(),
        },
      })
    ).id;
    const session = await app.get(SessionService).createSession(userId);
    cookie = `${SESSION_COOKIE_NAME}=${session}`;
    first = await organization('FIRST', 'ACTIVE');
    second = await organization('SECOND', 'ACTIVE');
    pending = await organization('PENDING', 'PENDING');
  });

  afterAll(async () => {
    // An undefined id would widen a delete to every row
    if (userId) {
      await prisma.achievement.deleteMany({ where: { userId } });
    }
    // Together: an institution that still exists may not lose its last admin
    await prisma.$transaction([
      prisma.user.deleteMany({ where: { id: { in: userId ? [userId] : [] } } }),
      prisma.organization.deleteMany({ where: { id: { in: orgIds } } }),
    ]);
    await app.close();
  });

  it('chooses an institution', async () => {
    expect(
      await saved({ organizationId: first, title: 'Lecturer' }),
    ).toMatchObject({ organizationId: first, title: 'Lecturer' });
    expect(await affiliations()).toEqual([
      { organizationId: first, title: 'Lecturer', isPrimary: true },
    ]);
  });

  it('keeps the old institution as secondary when changing', async () => {
    await saved({ organizationId: second, title: 'Professor' });

    expect(await affiliations()).toEqual([
      { organizationId: first, title: 'Lecturer', isPrimary: false },
      { organizationId: second, title: 'Professor', isPrimary: true },
    ]);
  });

  it('changes only the title', async () => {
    await saved({ organizationId: second, title: 'Dean' });

    expect(await affiliations()).toEqual([
      { organizationId: first, title: 'Lecturer', isPrimary: false },
      { organizationId: second, title: 'Dean', isPrimary: true },
    ]);
  });

  it('keeps the affiliation when the body has none', async () => {
    expect(await saved({})).toMatchObject({
      organizationId: second,
      title: 'Dean',
    });
  });

  it('removes the primary and promotes no other on null', async () => {
    expect(await saved({ organizationId: null })).toBeNull();
    expect(await affiliations()).toEqual([
      { organizationId: first, title: 'Lecturer', isPrimary: false },
    ]);
  });

  it('refuses a pending institution', async () => {
    await save({ organizationId: pending }).expect(400);

    expect(await affiliations()).toHaveLength(1);
  });

  it('edits the title at a primary institution that is no longer active', async () => {
    await saved({ organizationId: second });
    await prisma.organization.update({
      where: { id: second },
      data: { status: 'SUSPENDED' },
    });

    expect(
      await saved({ organizationId: second, title: 'Emeritus' }),
    ).toMatchObject({ organizationId: second, title: 'Emeritus' });

    // Once removed, it cannot be chosen again
    await saved({ organizationId: null });
    await save({ organizationId: second }).expect(400);
  });

  it('leaves verified achievements and admin rights as they were', async () => {
    await saved({ organizationId: first });
    const achievement = await prisma.achievement.create({
      data: {
        userId,
        organizationId: first,
        type: 'PUBLICATION',
        title: 'Graph search for course data',
        year: 2025,
        status: 'VERIFIED',
        submittedAt: new Date(),
        reviewedById: userId,
        reviewedAt: new Date(),
      },
    });
    const admin = await prisma.organizationAdmin.create({
      data: { organizationId: first, userId },
    });
    const rows = async () =>
      JSON.stringify([
        await prisma.achievement.findUnique({ where: { id: achievement.id } }),
        await prisma.organizationAdmin.findUnique({ where: { id: admin.id } }),
      ]);
    const before = await rows();

    await saved({ organizationId: await organization('THIRD', 'ACTIVE') });
    expect(await rows()).toBe(before);

    await saved({ organizationId: first });
    await saved({ organizationId: null });
    expect(await rows()).toBe(before);
  });
});
