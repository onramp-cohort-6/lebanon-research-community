import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import type { ResearcherListResponse } from '@repo/contracts';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { SessionService } from '../src/auth/session.service';
import { PrismaService } from '../src/database/prisma.service';

// The community directory (task-10) through the real API and Postgres. Each
// run makes its own people, all named with this run's token so searches only
// see them, and deletes them at the end.
describe('Researcher directory (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let cookie: string;
  const run = Date.now().toString(36);
  const dir = `Dir${run}`; // the filter tests' people
  const pager = `Pg${run}`; // the paging test's people
  const userIds: string[] = [];
  const orgIds: string[] = [];
  const ids: Record<string, string> = {};

  const person = async (
    label: string,
    name: string,
    profile: { city: string; isAbroad: boolean } | null,
    onboarded = true,
  ) => {
    const u = await prisma.user.create({
      data: {
        email: `${label}-${run}@directory-test.example`,
        name,
        onboardedAt: onboarded ? new Date() : null,
        ...(profile && {
          profile: { create: { headline: `${label} headline`, ...profile } },
        }),
      },
    });
    userIds.push(u.id);
    ids[label] = u.id;
    return u.id;
  };
  const list = async (query: Record<string, string>) => {
    const res = await request(app.getHttpServer())
      .get('/researchers')
      .query(query)
      .set('Cookie', cookie)
      .expect(200);
    return res.body as ResearcherListResponse;
  };
  const names = async (query: Record<string, string>) =>
    (await list({ q: dir, ...query })).researchers.map((r) => r.name);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    const viewer = await person('viewer', `Viewer ${run}`, null);
    cookie = `${SESSION_COOKIE_NAME}=${await app.get(SessionService).createSession(viewer)}`;

    const [home, away] = await Promise.all(
      ['Home', 'Away'].map((label) =>
        prisma.organization.create({
          data: {
            name: `${label} University ${run}`,
            shortName: `${label.toUpperCase()}${run}`,
            kind: 'UNIVERSITY',
          },
        }),
      ),
    );
    orgIds.push(home!.id, away!.id);
    ids.home = home!.id;
    ids.away = away!.id;

    // Uneven on purpose: each filter keeps a different subset
    const layla = await person('layla', `Layla Haddad ${dir}`, {
      city: 'Beirut',
      isAbroad: false,
    });
    const omar = await person('omar', `Omar Khalil ${dir}`, {
      city: 'Paris',
      isAbroad: true,
    });
    const rana = await person('rana', `Rana Saad ${dir}`, {
      city: 'beirut',
      isAbroad: false,
    });
    await person(
      'hidden',
      `Hidden Person ${dir}`,
      { city: 'Beirut', isAbroad: false },
      false,
    );

    await prisma.affiliation.createMany({
      data: [
        { userId: layla, organizationId: home!.id, isPrimary: true },
        { userId: omar, organizationId: away!.id, isPrimary: true },
        { userId: omar, organizationId: home!.id, isPrimary: false },
      ],
    });
    const now = new Date();
    await prisma.achievement.createMany({
      data: [
        {
          userId: omar,
          type: 'PUBLICATION',
          title: 'Verified paper',
          year: 2025,
          status: 'VERIFIED',
          organizationId: away!.id,
          submittedAt: now,
          reviewedAt: now,
        },
        {
          userId: rana,
          type: 'GRANT',
          title: 'Rejected grant',
          year: 2024,
          status: 'REJECTED',
          organizationId: home!.id,
          submittedAt: now,
          reviewedAt: now,
          rejectionReason: 'Not in our records',
        },
        {
          userId: layla,
          type: 'AWARD',
          title: 'Self-reported award',
          year: 2023,
        },
      ],
    });

    for (let i = 1; i <= 25; i++) {
      await person(`pager${i}`, `${pager} ${String(i).padStart(2, '0')}`, {
        city: 'Tripoli',
        isAbroad: false,
      });
    }
  });

  afterAll(async () => {
    await prisma.achievement.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
    await app.close();
  });

  it('requires a session', async () => {
    await request(app.getHttpServer()).get('/researchers').expect(401);
  });

  it('lists only people who finished onboarding, sorted by name', async () => {
    const page = await list({ q: dir });
    expect(page.researchers.map((r) => r.name)).toEqual([
      `Layla Haddad ${dir}`,
      `Omar Khalil ${dir}`,
      `Rana Saad ${dir}`,
    ]);
    expect(page.total).toBe(3);
    expect(page.nextCursor).toBeNull();
  });

  it('finds a name from its words, in any order and case', async () => {
    expect(await names({ q: `haddad LAYLA ${dir}` })).toEqual([
      `Layla Haddad ${dir}`,
    ]);
    expect(await names({ q: `khal ${dir}` })).toEqual([`Omar Khalil ${dir}`]);
  });

  it('treats % and _ in a search as text', async () => {
    expect((await list({ q: `% ${dir}` })).researchers).toEqual([]);
    expect((await list({ q: `_ ${dir}` })).researchers).toEqual([]);
  });

  it('finds people by their primary institution’s short name', async () => {
    // Omar is also at Home, but not as his primary affiliation
    expect(
      (await list({ q: `home${run}` })).researchers.map((r) => r.name),
    ).toEqual([`Layla Haddad ${dir}`]);
  });

  it('filters by city in any case', async () => {
    expect(await names({ city: 'BEIRUT' })).toEqual([
      `Layla Haddad ${dir}`,
      `Rana Saad ${dir}`,
    ]);
  });

  it.each(['%', 'Beiru_', '\\'])(
    'treats %j in a city as text',
    async (city) => {
      expect(await names({ city })).toEqual([]);
    },
  );

  it('filters by Lebanon or abroad', async () => {
    expect(await names({ location: 'ABROAD' })).toEqual([`Omar Khalil ${dir}`]);
    expect(await names({ location: 'LEBANON' })).toEqual([
      `Layla Haddad ${dir}`,
      `Rana Saad ${dir}`,
    ]);
  });

  it('filters by any affiliation with an institution', async () => {
    expect(await names({ organizationId: ids.home! })).toEqual([
      `Layla Haddad ${dir}`,
      `Omar Khalil ${dir}`,
    ]);
  });

  it('keeps only people with a verified achievement when asked', async () => {
    expect(await names({ verifiedOnly: 'true' })).toEqual([
      `Omar Khalil ${dir}`,
    ]);
    expect(await names({ verifiedOnly: 'false' })).toHaveLength(3);
  });

  it('combines filters', async () => {
    expect(await names({ city: 'beirut', organizationId: ids.home! })).toEqual([
      `Layla Haddad ${dir}`,
    ]);
  });

  it('shows the card the directory needs', async () => {
    const [omar] = (await list({ q: `omar ${dir}` })).researchers;
    expect(omar).toMatchObject({
      id: ids.omar,
      headline: 'omar headline',
      city: 'Paris',
      isAbroad: true,
      primaryAffiliation: { id: ids.away, shortName: `AWAY${run}` },
      verifiedAchievementCount: 1,
      connectionCount: 0,
    });
  });

  it('pages by name without repeating or skipping anyone', async () => {
    const first = await list({ q: pager });
    expect(first.researchers).toHaveLength(20);
    expect(first.total).toBe(25);
    expect(first.nextCursor).toEqual(expect.any(String));

    const second = await list({ q: pager, cursor: first.nextCursor! });
    expect(second.researchers).toHaveLength(5);
    expect(second.total).toBe(25);
    expect(second.nextCursor).toBeNull();

    const all = [...first.researchers, ...second.researchers].map(
      (r) => r.name,
    );
    expect(all).toEqual(
      Array.from(
        { length: 25 },
        (_, i) => `${pager} ${String(i + 1).padStart(2, '0')}`,
      ),
    );
  });

  it.each([
    [{ cursor: 'bm90LWEtY3Vyc29y' }],
    [{ organizationId: 'not-a-uuid' }],
    [{ location: 'MOON' }],
    [{ verifiedOnly: 'yes please' }],
  ])('answers 400 to a bad query %j', async (query) => {
    await request(app.getHttpServer())
      .get('/researchers')
      .query(query)
      .set('Cookie', cookie)
      .expect(400);
  });
});
