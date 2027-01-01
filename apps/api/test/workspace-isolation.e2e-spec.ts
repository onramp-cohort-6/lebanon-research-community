import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  ApiErrorResponse,
  MemberListResponse,
  WorkspaceSummaryResponse,
} from '@repo/contracts';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { PrismaService } from '../src/database/prisma.service';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { ownerPrisma } from './owner-prisma';

const NO_WORKSPACE = '00000000-0000-7000-8000-000000000000';

// Tenant isolation through the real API and Postgres (task-5, pass-bar item
// 3): a member of one club cannot see another club, and a list never carries
// another club's rows. Each run makes its own clubs and people and deletes
// them at the end.
describe('Workspace isolation (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const run = Date.now().toString(36);
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};

  const person = async (label: string) => {
    const u = await prisma.user.create({
      data: {
        email: `${label}-${run}@isolation-test.example`,
        name: label,
        onboardedAt: new Date(),
        profile: { create: { headline: `${label} headline` } },
      },
    });
    ids[label] = u.id;
    const session = await app.get(SessionService).createSession(u.id);
    cookies[label] = `${SESSION_COOKIE_NAME}=${session}`;
  };
  const club = async (
    label: string,
    members: [string, 'ADMIN' | 'MEMBER'][],
  ) => {
    const w = await prisma.workspace.create({
      data: {
        slug: `test-${run}-${label.toLowerCase()}`,
        name: `Club ${label}`,
        kind: 'CLUB',
        joinPolicy: 'APPROVAL_REQUIRED',
      },
    });
    ids[label] = w.id;
    await ownerPrisma().membership.createMany({
      data: members.map(([who, role]) => ({
        workspaceId: w.id,
        userId: ids[who]!,
        role,
      })),
    });
  };
  const get = (who: string, path: string) =>
    request(app.getHttpServer())
      .get(path)
      .set('Cookie', cookies[who] as string);
  const memberIds = (body: MemberListResponse) =>
    body.members.map((m) => m.user.id).sort();

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    // amal runs club A, bilal is only in club B, carla is in both
    for (const label of ['amal', 'bilal', 'carla']) await person(label);
    await club('A', [
      ['amal', 'ADMIN'],
      ['carla', 'MEMBER'],
    ]);
    await club('B', [
      ['bilal', 'ADMIN'],
      ['carla', 'MEMBER'],
    ]);
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({
      where: { slug: { startsWith: `test-${run}-` } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [ids.amal!, ids.bilal!, ids.carla!] } },
    });
    await app.close();
    await ownerPrisma().$disconnect();
  });

  it('the app connects as cedar_app, so row-level security binds it', async () => {
    const [me] = await prisma.$queryRaw<
      { current_user: string; rolsuper: boolean; rolbypassrls: boolean }[]
    >`SELECT current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`;
    expect(me).toEqual({
      current_user: 'cedar_app',
      rolsuper: false,
      rolbypassrls: false,
    });
  });

  it('shows a member their own workspace, with their role', async () => {
    const res = await get('amal', `/workspaces/${ids.A}`).expect(200);
    expect(res.body as WorkspaceSummaryResponse).toEqual({
      id: ids.A,
      slug: `test-${run}-a`,
      name: 'Club A',
      kind: 'CLUB',
      role: 'ADMIN',
      canAddPapers: true,
    });
  });

  it('answers a member of A 404 for workspace B and its members', async () => {
    await get('amal', `/workspaces/${ids.B}`).expect(404);
    await get('amal', `/workspaces/${ids.B}/members`).expect(404);
  });

  it('gives the same 404 for another club as for one that does not exist', async () => {
    const other = await get('amal', `/workspaces/${ids.B}`).expect(404);
    const missing = await get('amal', `/workspaces/${NO_WORKSPACE}`).expect(
      404,
    );
    // Every response has its own request ID (task-51); the rest must match
    const withoutId = (body: ApiErrorResponse) => ({
      ...body,
      requestId: undefined,
    });
    expect(withoutId(other.body as ApiErrorResponse)).toEqual(
      withoutId(missing.body as ApiErrorResponse),
    );
  });

  it("never lists B's members in A, even for someone in both", async () => {
    const res = await get('carla', `/workspaces/${ids.A}/members`).expect(200);
    const body = res.body as MemberListResponse;
    expect(memberIds(body)).toEqual([ids.amal, ids.carla].sort());
    expect(memberIds(body)).not.toContain(ids.bilal);
    expect(body.members[0]).toMatchObject({
      user: { id: ids.amal, name: 'amal', headline: 'amal headline' },
      role: 'ADMIN',
    });
    expect(body.joinRequests).toEqual([]);
  });

  it("lists B's members for B's own member", async () => {
    const res = await get('bilal', `/workspaces/${ids.B}/members`).expect(200);
    expect(memberIds(res.body as MemberListResponse)).toEqual(
      [ids.bilal, ids.carla].sort(),
    );
  });

  it('answers 404 for an id that is not a UUID', async () => {
    await get('amal', '/workspaces/not-a-uuid').expect(404);
  });

  it('answers 401 without a session', async () => {
    await request(app.getHttpServer()).get(`/workspaces/${ids.A}`).expect(401);
  });
});
