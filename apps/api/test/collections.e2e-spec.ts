import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  CollectionDetailResponse,
  CollectionListResponse,
  CollectionResponse,
  PaperReaderResponse,
} from '@repo/contracts';
import type { PrismaClient } from '@repo/db';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { PrismaService } from '../src/database/prisma.service';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { ownerPrisma } from './owner-prisma';

// Reading lists through the real API and Postgres with row-level security
// (task-33): who can read and change a list, and the order of its papers.
jest.setTimeout(30_000);

describe('Reading lists (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient; // the owner: fixtures and checks
  const run = randomUUID().slice(0, 8);
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  const papers: string[] = [];
  const clubs: string[] = [];
  let copyInMyClub: string;

  const person = async (label: string) => {
    const u = await prisma.user.create({
      data: {
        email: `${label}-${run}@lists-test.example`,
        name: label,
        onboardedAt: new Date(),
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
      post: (path: string) => request(server).post(path).set('Cookie', c),
      put: (path: string) => request(server).put(path).set('Cookie', c),
      delete: (path: string) => request(server).delete(path).set('Cookie', c),
    };
  };
  const lists = async (who: string) =>
    (
      (await as(who).get('/me/collections').expect(200))
        .body as CollectionListResponse
    ).collections;
  const create = async (who: string, name: string) =>
    (await as(who).post('/me/collections').send({ name }).expect(201))
      .body as CollectionResponse;
  const open = async (who: string, id: string) =>
    (await as(who).get(`/me/collections/${id}`).expect(200))
      .body as CollectionDetailResponse;
  const save = (who: string, paperId: string, collectionIds: string[]) =>
    as(who).put(`/papers/${paperId}/collections`).send({ collectionIds });
  const paperIds = (list: CollectionDetailResponse) =>
    list.papers.map((p) => p.id);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();
    for (const label of ['owner', 'other']) await person(label);

    for (const n of [1, 2, 3]) {
      const paper = await prisma.paper.create({
        data: {
          title: `Paper ${n} ${run}`,
          doi: `10.5555/lists-${run}-${n}`,
          venue: 'Venue',
          year: 2025,
          authors: { create: [{ position: 0, name: 'A. Author' }] },
        },
      });
      papers.push(paper.id);
    }
    // The same paper in a club of the owner's, and in one they are not in
    for (const [slug, member] of [
      ['mine', 'owner'],
      ['theirs', 'other'],
    ] as const) {
      const club = await prisma.workspace.create({
        data: {
          slug: `lists-${run}-${slug}`,
          name: `Lists ${slug}`,
          kind: 'CLUB',
          joinPolicy: 'OPEN',
        },
      });
      clubs.push(club.id);
      await prisma.membership.create({
        data: { workspaceId: club.id, userId: ids[member]!, role: 'MEMBER' },
      });
      const copy = await prisma.workspacePaper.create({
        data: { workspaceId: club.id, paperId: papers[0] },
      });
      if (slug === 'mine') copyInMyClub = copy.id;
    }
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({ where: { id: { in: clubs } } });
    await prisma.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
    await prisma.paper.deleteMany({ where: { id: { in: papers } } });
    await prisma.$disconnect();
    await app.close();
  });

  it('creates one default list, which cannot be deleted', async () => {
    // Two first reads at once still make one list
    await Promise.all([lists('owner'), lists('owner')]);
    const all = await lists('owner');
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({
      name: 'Reading list',
      isDefault: true,
      paperCount: 0,
      preview: [],
    });

    const refused = await as('owner')
      .delete(`/me/collections/${all[0]!.id}`)
      .expect(400);
    expect(refused.body).toMatchObject({
      message: 'Your default reading list cannot be deleted.',
    });
  });

  it('creates a list, adds and orders papers, opens and deletes it', async () => {
    const list = await create('owner', 'Thesis');
    const [a, b, c] = papers as [string, string, string];
    for (const id of [a, b, c]) await save('owner', id, [list.id]).expect(200);

    const opened = await open('owner', list.id);
    expect(paperIds(opened)).toEqual([a, b, c]);
    expect(opened.paperCount).toBe(3);
    expect(opened.papers[0]).toMatchObject({
      authors: ['A. Author'],
      venue: 'Venue',
      year: 2025,
      // Only the copy in the caller's own club
      workspaceCopies: [
        {
          workspaceSlug: `lists-${run}-mine`,
          workspaceName: 'Lists mine',
          workspacePaperId: copyInMyClub,
        },
      ],
    });

    const ordered = await as('owner')
      .put(`/me/collections/${list.id}/order`)
      .send({ paperIds: [c, a, b] })
      .expect(200);
    expect(paperIds(ordered.body as CollectionDetailResponse)).toEqual([
      c,
      a,
      b,
    ]);
    expect(paperIds(await open('owner', list.id))).toEqual([c, a, b]);
    await as('owner')
      .put(`/me/collections/${list.id}/order`)
      .send({ paperIds: [c, a] })
      .expect(400);

    // Unsave one, then save it again: it goes to the end
    await save('owner', a, []).expect(200);
    await save('owner', a, [list.id]).expect(200);
    expect(paperIds(await open('owner', list.id))).toEqual([c, b, a]);

    // The club reader says which of the reader's lists hold the paper
    const reader = await as('owner')
      .get(`/workspaces/${clubs[0]}/papers/${copyInMyClub}/text`)
      .expect(200);
    expect(reader.body as PaperReaderResponse).toMatchObject({
      paperId: a,
      viewerCollectionIds: [list.id],
    });

    await as('owner').delete(`/me/collections/${list.id}`).expect(200);
    await as('owner').get(`/me/collections/${list.id}`).expect(404);
    expect(
      await prisma.collectionPaper.count({ where: { collectionId: list.id } }),
    ).toBe(0);
  });

  it('gives nobody else a way to read or change a list', async () => {
    const list = await create('owner', 'Private');
    await save('owner', papers[0]!, [list.id]).expect(200);

    await as('other').get(`/me/collections/${list.id}`).expect(404);
    await as('other').delete(`/me/collections/${list.id}`).expect(404);
    await as('other')
      .put(`/me/collections/${list.id}/order`)
      .send({ paperIds: [papers[0]] })
      .expect(404);
    await save('other', papers[1]!, [list.id]).expect(404);
    expect((await lists('other')).map((l) => l.id)).not.toContain(list.id);
    expect(paperIds(await open('owner', list.id))).toEqual([papers[0]]);
  });

  it('removes a paper from a list, once, and only for its owner', async () => {
    const list = await create('owner', 'Remove');
    const [a, b] = papers as [string, string];
    await save('owner', a, [list.id]).expect(200);
    await save('owner', b, [list.id]).expect(200);
    const path = `/me/collections/${list.id}/papers/${a}`;

    await as('other').delete(path).expect(404);
    expect(paperIds(await open('owner', list.id))).toEqual([a, b]);

    await as('owner').delete(path).expect(204);
    expect(paperIds(await open('owner', list.id))).toEqual([b]);
    const again = await as('owner').delete(path).expect(404);
    expect(again.body).toMatchObject({
      message: 'This paper is not in this reading list.',
    });
  });

  it('answers 404 for a paper that does not exist', async () => {
    const res = await save('owner', randomUUID(), []).expect(404);
    expect(res.body).toMatchObject({ message: 'Paper not found.' });
  });

  it('gives two papers saved at once their own positions', async () => {
    const list = await create('owner', 'Parallel');
    await Promise.all([
      save('owner', papers[0]!, [list.id]).expect(200),
      save('owner', papers[1]!, [list.id]).expect(200),
    ]);
    const rows = await prisma.collectionPaper.findMany({
      where: { collectionId: list.id },
      orderBy: { position: 'asc' },
    });
    expect(rows.map((r) => r.position)).toEqual([0, 1]);
  });

  it('removes a paper while the same list is being reordered', async () => {
    const list = await create('owner', 'Two tabs');
    const [a, b] = papers as [string, string, string];
    for (let round = 0; round < 10; round++) {
      await save('owner', a, [list.id]).expect(200);
      await save('owner', b, [list.id]).expect(200);
      const [removed, reordered] = await Promise.all([
        as('owner').delete(`/me/collections/${list.id}/papers/${a}`),
        as('owner')
          .put(`/me/collections/${list.id}/order`)
          .send({ paperIds: [b, a] }),
      ]);
      expect(removed.status).toBe(204);
      // 400 when the removal went first: the order names a paper already gone
      expect([200, 400]).toContain(reordered.status);
    }
  });

  it('hides one user’s rows from another in the database itself', async () => {
    const list = await create('owner', 'Hidden');
    await save('owner', papers[0]!, [list.id]).expect(200);
    const api = app.get(PrismaService); // connects as cedar_app
    const seenBy = (userId: string) =>
      api.forUser(userId, async (tx) => [
        await tx.collection.count({ where: { id: list.id } }),
        await tx.collectionPaper.count({ where: { collectionId: list.id } }),
      ]);

    expect(await seenBy(ids.owner!)).toEqual([1, 1]);
    expect(await seenBy(ids.other!)).toEqual([0, 0]);
    await expect(
      api.forUser(ids.other!, (tx) =>
        tx.collectionPaper.createMany({
          data: [
            {
              userId: ids.owner!,
              collectionId: list.id,
              paperId: papers[1]!,
              position: 9,
            },
          ],
        }),
      ),
    ).rejects.toThrow(/row-level security/i);
  });
});
