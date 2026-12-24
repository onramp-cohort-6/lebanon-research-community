import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import {
  DiscoveryModule,
  DiscoveryService,
  MetadataScanner,
} from '@nestjs/core';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  ClubDetailResponse,
  ClubSessionListResponse,
  LibrarySearchResponse,
  WorkspaceListResponse,
  WorkspacePaperListResponse,
} from '@repo/contracts';
import type { PrismaClient } from '@repo/db';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import {
  AI_PROVIDER,
  ASK_OUTPUT_MARKER,
  EMBEDDING_MODEL,
} from '../src/ai/ai.constants';
import { AiService } from '../src/ai/ai.service';
import { FakeAiProvider, fakeVector } from '../src/ai/fake.provider';
import { NON_MEMBERS_ALLOWED_KEY } from '../src/auth/decorators';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { READING_PROMPT_VERSION } from '../src/papers/reading/reading-prompts';
import { ownerPrisma } from './owner-prisma';

// Tenant isolation of everything a club keeps private (task-23,
// PROJECT_CONTEXT.md section 8 test 3): papers, full text, chunks, search,
// AI output, chats, notes, ratings, sessions and PDFs. The routes under
// /workspaces/:workspaceId are read from the app, not listed here, so a new
// one is checked without anyone remembering to add it.
jest.setTimeout(60_000);

// The routes under /workspaces/:workspaceId when this suite was written
const MIN_WORKSPACE_ROUTES = 29;

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

interface Route {
  method: Method;
  path: string; // as Nest declares it, with :params
  nonMembersAllowed: boolean;
}

const routeKey = (route: Route) =>
  `${route.method.toUpperCase()} ${route.path}`;
const paramsOf = (path: string) =>
  [...path.matchAll(/:(\w+)/g)].map((m) => m[1]!);

/** Every controller route the app registered that takes a :workspaceId. */
function workspaceRoutes(
  discovery: DiscoveryService,
  scanner: MetadataScanner,
): Route[] {
  const paths = (target: object): string[] => {
    const path = Reflect.getMetadata(PATH_METADATA, target) as
      string | string[] | undefined;
    return path === undefined ? [] : [path].flat();
  };
  return discovery.getControllers().flatMap((wrapper) => {
    const controller = wrapper.metatype as { prototype: object };
    const prototype = controller.prototype as Record<string, object>;
    return scanner.getAllMethodNames(prototype).flatMap((name) => {
      const handler = prototype[name]!;
      const verb = Reflect.getMetadata(METHOD_METADATA, handler) as
        RequestMethod | undefined;
      if (verb === undefined) return [];
      return paths(controller).flatMap((base) =>
        paths(handler).flatMap((own) => {
          const path = `/${base}/${own}`
            .replace(/\/+/g, '/')
            .replace(/(.)\/$/, '$1');
          if (!path.includes(':workspaceId')) return [];
          const method = RequestMethod[verb].toLowerCase();
          if (!['get', 'post', 'put', 'patch', 'delete'].includes(method)) {
            throw new Error(`${path}: teach this suite the ${method} method`);
          }
          return [
            {
              method: method as Method,
              path,
              nonMembersAllowed:
                Reflect.getMetadata(NON_MEMBERS_ALLOWED_KEY, handler) === true,
            },
          ];
        }),
      );
    });
  });
}

describe('Tenant isolation (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient; // the owner: fixtures and checks
  let routes: Route[];
  const run = randomUUID().slice(0, 8);
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  // Written only into club B's private data: no other response may hold it
  const MARKER = `B-SECRET-${run}`;
  // Words a search or a question can share with B's passages without the
  // marker itself being typed by the caller
  const WORDS = 'quokka lighthouse xylophone';
  const A_TEXT = `${WORDS} cedar rings`;
  const B_TEXT = `${WORDS} ${MARKER}`;

  const leaks = (text: string) =>
    text.toLowerCase().includes(MARKER.toLowerCase());

  const person = async (label: string) => {
    const u = await prisma.user.create({
      data: {
        email: `${label}-${run}@tenant-test.example`,
        name: label,
        onboardedAt: new Date(),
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
        slug: `iso-${run}-${label.toLowerCase()}`,
        name: `Club ${label}`,
        kind: 'CLUB',
        joinPolicy: 'APPROVAL_REQUIRED',
      },
    });
    ids[label] = w.id;
    await prisma.membership.createMany({
      data: members.map(([who, role]) => ({
        workspaceId: w.id,
        userId: ids[who]!,
        role,
      })),
    });
  };
  const readerText = (text: string) => [
    {
      number: '1',
      heading: 'Introduction',
      isReferences: false,
      paragraphs: [{ id: 's1p1', text }],
    },
  ];
  const chunkOf = async (
    workspaceId: string,
    paperId: string,
    text: string,
  ) => {
    const id = randomUUID();
    await prisma.$executeRaw`
      INSERT INTO paper_chunk (id, workspace_id, workspace_paper_id, position,
        section_heading, first_paragraph_id, last_paragraph_id, text,
        token_count, embedding, embedding_model)
      VALUES (${id}::uuid, ${workspaceId}::uuid, ${paperId}::uuid, 0,
        'Introduction', 's1p1', 's1p1', ${text}, 10,
        ${`[${fakeVector(text).join(',')}]`}::vector, ${EMBEDDING_MODEL})`;
    return id;
  };

  // Every body is read as text, so a stream and JSON are searched alike
  const call = async (
    who: string,
    method: Method,
    url: string,
    body?: object,
  ) => {
    const test = request(app.getHttpServer())
      [method](url)
      .set('Cookie', cookies[who]!)
      .buffer(true)
      .parse((res, done) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => (data += chunk));
        res.on('end', () => done(null, data));
      });
    // As the reader's EventSource asks: only then may a reading mode generate
    if (url.includes('/ai/')) test.set('Accept', 'text/event-stream');
    const res = await (body ? test.send(body) : test);
    const text = typeof res.body === 'string' ? res.body : '';
    return { status: res.status, headers: res.headers, text };
  };
  const json = <T>(res: { text: string }) => JSON.parse(res.text) as T;
  const messageOf = (res: { text: string }) =>
    json<{ message: string }>(res).message;

  /** Fills a route's params; a param this map does not know fails the test. */
  const fill = (route: Route, values: Record<string, string>) => {
    const path = route.path.replace(/:(\w+)/g, (_, name: string) => {
      const value = values[name];
      if (!value) {
        throw new Error(
          `${routeKey(route)}: unknown param :${name}. Add it to bParams() in tenant-isolation.e2e-spec.ts, with a fixture in club B`,
        );
      }
      return value;
    });
    return path + (queries[routeKey(route)] ?? '');
  };
  // The query a route refuses to answer without
  const queries: Record<string, string> = {
    'GET /workspaces/:workspaceId/papers/search': `?q=${encodeURIComponent(WORDS)}`,
  };
  /** Club B's id for every param a workspace route takes. */
  const bParams = (route: Route): Record<string, string> => ({
    workspaceId: ids.B!,
    paperId: ids.paperB!,
    chatId: ids.chatB!,
    noteId: ids.noteB!,
    sessionId: ids.sessionB!,
    // Only an approved request can be undone
    requestId: route.path.endsWith('/undo')
      ? ids.approvedRequestB!
      : ids.requestB!,
    invitationId: ids.invitationB!,
    userId: ids.bob!,
    mode: 'SUMMARY',
  });
  // A valid body for each route that reads one, so a call that got past the
  // tenant checks would act, not stop at validation. The guard runs before
  // the body pipe, so a non-member's answer does not depend on it
  const bodyOf = (route: Route): object | undefined => {
    const bodies: Record<string, object> = {
      'PATCH /workspaces/:workspaceId': {
        name: 'Taken over',
        joinPolicy: 'OPEN',
      },
      'POST /workspaces/:workspaceId/papers/:paperId/notes': {
        body: 'Intruder note',
        visibility: 'WORKSPACE',
      },
      'PATCH /workspaces/:workspaceId/papers/:paperId/notes/:noteId': {
        body: 'Taken over',
      },
      'PATCH /workspaces/:workspaceId/join-requests/:requestId': {
        decision: 'APPROVE',
      },
      'PATCH /workspaces/:workspaceId/members/:userId': { role: 'MODERATOR' },
      'POST /workspaces/:workspaceId/papers': {
        source: 'PDF',
        fileId: ids.pdfB,
      },
      'POST /workspaces/:workspaceId/papers/semantic-search': { query: WORDS },
      'POST /workspaces/:workspaceId/papers/:paperId/ask': {
        question: WORDS,
      },
      'PUT /workspaces/:workspaceId/papers/:paperId/rating': { stars: 1 },
      'POST /workspaces/:workspaceId/sessions': sessionBody(),
      'PATCH /workspaces/:workspaceId/sessions/:sessionId': sessionBody(),
      'POST /workspaces/:workspaceId/invitations': {
        by: 'EMAIL',
        email: `intruder-${run}@tenant-test.example`,
        role: 'ADMIN',
      },
    };
    return bodies[routeKey(route)];
  };
  const sessionBody = () => ({
    title: 'Taken over',
    startsAt: new Date(Date.now() + 172_800_000).toISOString(),
    location: 'Elsewhere',
    hostId: ids.alice,
  });

  beforeAll(async () => {
    // Never Gemini, even with a key in the environment
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule, DiscoveryModule],
    })
      .overrideProvider(AI_PROVIDER)
      .useValue(new FakeAiProvider())
      .compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();
    routes = workspaceRoutes(
      moduleFixture.get(DiscoveryService),
      new MetadataScanner(),
    );

    // alice runs A, so no role check of A's routes can hide a scoping hole;
    // both is in A and B; bob and boss are only in B; carol and dan asked to
    // join B
    for (const label of ['alice', 'both', 'bob', 'boss', 'carol', 'dan']) {
      await person(label);
    }
    await club('A', [
      ['alice', 'ADMIN'],
      ['both', 'MEMBER'],
    ]);
    await club('B', [
      ['boss', 'ADMIN'],
      ['both', 'MEMBER'],
      ['bob', 'MEMBER'],
    ]);

    const catalog = await prisma.paper.create({
      data: { title: `Cedar rings ${run}`, doi: `10.1000/iso-${run}-a` },
    });
    ids.paperA = (
      await prisma.workspacePaper.create({
        data: {
          workspaceId: ids.A!,
          paperId: catalog.id,
          indexStatus: 'INDEXED',
          indexSource: 'PDF',
          readerText: readerText(A_TEXT),
        },
      })
    ).id;
    await chunkOf(ids.A!, ids.paperA, A_TEXT);

    ids.pdfB = (
      await prisma.storedFile.create({
        data: {
          ownerId: ids.boss!,
          workspaceId: ids.B!,
          purpose: 'PAPER_PDF',
          status: 'READY',
          objectKey: `paper-pdfs/${randomUUID()}.pdf`,
          contentType: 'application/pdf',
          sizeBytes: 1000,
          originalName: `${MARKER}.pdf`,
          uploadedAt: new Date(),
        },
      })
    ).id;
    // A draft: it has no public catalog entry, everything of it is B's
    ids.paperB = (
      await prisma.workspacePaper.create({
        data: {
          workspaceId: ids.B!,
          pdfFileId: ids.pdfB,
          title: `Draft ${MARKER}`,
          indexStatus: 'INDEXED',
          indexSource: 'PDF',
          readerText: readerText(B_TEXT),
        },
      })
    ).id;
    const chunkId = await chunkOf(ids.B!, ids.paperB, B_TEXT);

    const point = {
      text: `A finding of ${MARKER}`,
      citations: [{ sectionNumber: '1', paragraphId: 's1p1' }],
    };
    await prisma.paperSummary.create({
      data: {
        workspaceId: ids.B!,
        workspacePaperId: ids.paperB,
        mode: 'SUMMARY',
        promptVersion: READING_PROMPT_VERSION.SUMMARY,
        model: app.get(AiService).chatModel,
        status: 'READY',
        blocks: [{ heading: 'Problem', points: [point] }],
      },
    });
    ids.chatB = (
      await prisma.paperChat.create({
        data: {
          workspaceId: ids.B!,
          userId: ids.bob!,
          scope: 'PAPER',
          workspacePaperId: ids.paperB,
          title: `Question about ${MARKER}`,
        },
      })
    ).id;
    const message = {
      workspaceId: ids.B!,
      userId: ids.bob!,
      chatId: ids.chatB,
    };
    await prisma.chatMessage.create({
      data: {
        ...message,
        role: 'USER',
        text: `What is ${MARKER}?`,
        createdAt: new Date(Date.now() - 1000),
      },
    });
    const answer = await prisma.chatMessage.create({
      data: {
        ...message,
        role: 'ASSISTANT',
        text: point.text,
        points: [point],
        grounded: true,
      },
    });
    await prisma.chatCitation.create({
      data: {
        workspaceId: ids.B!,
        userId: ids.bob!,
        messageId: answer.id,
        workspacePaperId: ids.paperB,
        chunkId,
        sectionNumber: '1',
        paragraphId: 's1p1',
        position: 0,
      },
    });

    // bob's: the pinned critique, shared with the club, and a private one
    const note = {
      workspaceId: ids.B!,
      workspacePaperId: ids.paperB,
      userId: ids.bob!,
    };
    ids.noteB = (
      await prisma.paperNote.create({
        data: {
          ...note,
          visibility: 'WORKSPACE',
          body: `Critique of ${MARKER}`,
          paragraphId: 's1p1',
          pinnedAt: new Date(),
        },
      })
    ).id;
    await prisma.paperNote.create({
      data: {
        ...note,
        visibility: 'PRIVATE',
        body: `My own note on ${MARKER}`,
      },
    });
    ids.sessionB = (
      await prisma.clubSession.create({
        data: {
          workspaceId: ids.B!,
          hostId: ids.boss!,
          title: `Meeting on ${MARKER}`,
          startsAt: new Date(Date.now() + 86_400_000),
          meetingUrl: `https://meet.example/${MARKER}`,
        },
      })
    ).id;
    ids.requestB = (
      await prisma.joinRequest.create({
        data: {
          workspaceId: ids.B!,
          userId: ids.carol!,
          message: `I read about ${MARKER}`,
          status: 'PENDING',
        },
      })
    ).id;
    ids.approvedRequestB = (
      await prisma.joinRequest.create({
        data: {
          workspaceId: ids.B!,
          userId: ids.dan!,
          status: 'APPROVED',
          decidedById: ids.boss!,
          decidedAt: new Date(),
        },
      })
    ).id;
    ids.invitationB = (
      await prisma.invitation.create({
        data: {
          workspaceId: ids.B!,
          email: `${MARKER.toLowerCase()}@tenant-test.example`,
          role: 'MEMBER',
          tokenHash: randomUUID(),
          invitedById: ids.boss!,
          expiresAt: new Date(Date.now() + 86_400_000),
        },
      })
    ).id;
    // Through the API, so the club's counters hold it as a real rating does
    await request(app.getHttpServer())
      .put(`/clubs/iso-${run}-b/rating`)
      .set('Cookie', cookies.bob!)
      .send({ stars: 2, review: `Review of ${MARKER}` })
      .expect(200);
  });

  afterAll(async () => {
    const userId = { in: Object.keys(cookies).map((label) => ids[label]!) };
    await prisma.workspace.deleteMany({
      where: { slug: { startsWith: `iso-${run}-` } },
    });
    await prisma.paper.deleteMany({
      where: { doi: { startsWith: `10.1000/iso-${run}-` } },
    });
    await prisma.aiRun.deleteMany({ where: { userId } });
    await prisma.storedFile.deleteMany({ where: { ownerId: userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await app.close();
    await prisma.$disconnect();
  });

  describe('every workspace route, read from the app', () => {
    it('finds them', () => {
      console.info(`tenant isolation: ${routes.length} workspace routes`);
      expect(routes.length).toBeGreaterThanOrEqual(MIN_WORKSPACE_ROUTES);
    });

    it("has a real B id for every param: B's admin reads every GET", async () => {
      // Without this, a 404 below could come from a wrong fixture id
      for (const route of routes.filter((r) => r.method === 'get')) {
        // A chat is its author's only
        const who = route.path.includes(':chatId') ? 'bob' : 'boss';
        const res = await call(who, 'get', fill(route, bParams(route)));
        expect([routeKey(route), res.status]).toEqual([routeKey(route), 200]);
      }
    });

    it("answers a non-member of B 404 on each, with nothing of B's", async () => {
      const wrong: string[] = [];
      for (const route of routes) {
        const res = await call(
          'alice',
          route.method,
          fill(route, bParams(route)),
          bodyOf(route),
        );
        const refused =
          res.status === 404 && messageOf(res) === 'Workspace not found.';
        if (leaks(res.text) || (!route.nonMembersAllowed && !refused)) {
          wrong.push(`${routeKey(route)} -> ${res.status} ${res.text}`);
        }
      }
      expect(wrong).toEqual([]);
    });

    it.each(['alice', 'both'])(
      "answers 404 for B's ids under A's routes, to %s",
      async (who) => {
        // The routes that name one thing inside a workspace. alice passes A's
        // role checks; both is a member of B too, but a plain member of A, so
        // A's moderator and admin routes answer 403 before looking anything up
        const byId = routes.filter((r) =>
          paramsOf(r.path).some((p) => p !== 'workspaceId' && p !== 'mode'),
        );
        expect(byId.length).toBeGreaterThan(0);
        const wrong: string[] = [];
        for (const route of byId) {
          const res = await call(
            who,
            route.method,
            fill(route, { ...bParams(route), workspaceId: ids.A! }),
            bodyOf(route),
          );
          // "Paper not found." and the like: past the guard, stopped by the
          // scope. An unknown route would say "Cannot GET ..."
          const scoped =
            res.status === 404 &&
            /^(Paper|Chat|Session|Join request|Member|Invitation|Note) not found( in this library)?\.$|^This note is not pinned\.$/.test(
              messageOf(res),
            );
          const roleRefused = who === 'both' && res.status === 403;
          if (leaks(res.text) || !(scoped || roleRefused)) {
            wrong.push(`${routeKey(route)} -> ${res.status} ${res.text}`);
          }
        }
        expect(wrong).toEqual([]);
      },
    );

    it.each(['alice', 'both'])(
      "shows nothing of B on A's own lists, to %s",
      async (who) => {
        // A's lists, down to those of its own paper (chats, notes)
        const lists = routes.filter(
          (r) =>
            r.method === 'get' &&
            paramsOf(r.path).every(
              (p) => p === 'workspaceId' || p === 'paperId',
            ),
        );
        const own = { workspaceId: ids.A!, paperId: ids.paperA! };
        for (const route of lists) {
          const res = await call(who, 'get', fill(route, own));
          // A's admin-only lists refuse a plain member
          expect([200, ...(who === 'both' ? [403] : [])]).toContain(res.status);
          expect([routeKey(route), leaks(res.text)]).toEqual([
            routeKey(route),
            false,
          ]);
        }
        const library = json<WorkspacePaperListResponse>(
          await call(who, 'get', `/workspaces/${ids.A}/papers`),
        );
        expect(library.papers.map((p) => [p.id, p.noteCount])).toEqual([
          [ids.paperA, 0],
        ]);
        const sessions = json<ClubSessionListResponse>(
          await call(who, 'get', `/workspaces/${ids.A}/sessions`),
        );
        expect(sessions.sessions).toEqual([]);
      },
    );
  });

  describe("B's ids mixed into A's paper", () => {
    it("cannot open, delete or continue B's chat on A's paper", async () => {
      const paper = `/workspaces/${ids.A}/papers/${ids.paperA}`;
      for (const res of [
        await call('alice', 'get', `${paper}/chats/${ids.chatB}`),
        await call('alice', 'delete', `${paper}/chats/${ids.chatB}`),
        await call('alice', 'post', `${paper}/ask`, {
          question: WORDS,
          chatId: ids.chatB,
        }),
      ]) {
        expect(res.status).toBe(404);
        expect(messageOf(res)).toBe('Chat not found.');
        expect(leaks(res.text)).toBe(false);
      }
    });

    it("cannot touch or reply to B's note on A's paper", async () => {
      const notes = `/workspaces/${ids.A}/papers/${ids.paperA}/notes`;
      const note = `${notes}/${ids.noteB}`;
      for (const [res, message] of [
        [
          await call('alice', 'patch', note, { body: 'Taken over' }),
          'Note not found.',
        ],
        [await call('alice', 'delete', note), 'Note not found.'],
        [await call('alice', 'put', `${note}/pin`), 'Note not found.'],
        [
          await call('alice', 'delete', `${note}/pin`),
          'This note is not pinned.',
        ],
        [
          await call('alice', 'post', notes, {
            body: 'A reply',
            parentId: ids.noteB,
          }),
          'Note not found.',
        ],
      ] as const) {
        expect([res.status, messageOf(res)]).toEqual([404, message]);
        expect(leaks(res.text)).toBe(false);
      }
    });

    it("cannot attach B's PDF to A's library", async () => {
      const res = await call('alice', 'post', `/workspaces/${ids.A}/papers`, {
        source: 'PDF',
        fileId: ids.pdfB,
      });
      expect(res.status).toBe(400);
      expect(leaks(res.text)).toBe(false);
    });
  });

  describe('search and retrieval', () => {
    const search = (who: string, clubLabel: string) =>
      call(
        who,
        'post',
        `/workspaces/${ids[clubLabel]}/papers/semantic-search`,
        { query: WORDS },
      );

    it("finds B's passage for B's member (the control)", async () => {
      const res = await search('bob', 'B');
      expect(res.status).toBe(200);
      expect(
        json<LibrarySearchResponse>(res).results.map((r) => r.paper.id),
      ).toEqual([ids.paperB]);
      expect(leaks(res.text)).toBe(true);
    });

    it.each(['alice', 'both'])(
      "finds only A's paper when %s searches A with B's words",
      async (who) => {
        const res = await search(who, 'A');
        expect(res.status).toBe(200);
        expect(
          json<LibrarySearchResponse>(res).results.map((r) => r.paper.id),
        ).toEqual([ids.paperA]);
        expect(leaks(res.text)).toBe(false);
      },
    );

    it("never puts B's passage in the prompt of a question on A's paper", async () => {
      const before = FakeAiProvider.chatRequests.length;
      const res = await call(
        'both',
        'post',
        `/workspaces/${ids.A}/papers/${ids.paperA}/ask`,
        { question: WORDS },
      );
      expect(res.status).toBe(200);
      expect(res.text).toContain('event: done');
      expect(leaks(res.text)).toBe(false);
      const prompts = FakeAiProvider.chatRequests
        .slice(before)
        .filter((r) => r.system.includes(ASK_OUTPUT_MARKER))
        .map((r) => JSON.stringify(r));
      expect(prompts).toHaveLength(1);
      expect(prompts[0]).toContain('cedar rings');
      expect(leaks(prompts[0]!)).toBe(false);
    });
  });

  describe('notes', () => {
    it("shows B's notes to B's member (the control)", async () => {
      const res = await call(
        'bob',
        'get',
        `/workspaces/${ids.B}/papers/${ids.paperB}/notes`,
      );
      expect(res.status).toBe(200);
      expect(res.text).toContain(`Critique of ${MARKER}`);
      expect(res.text).toContain(`My own note on ${MARKER}`);
    });
  });

  describe('ratings and sessions', () => {
    it("refuses a non-member's rating of B (403)", async () => {
      const res = await call('alice', 'put', `/clubs/iso-${run}-b/rating`, {
        stars: 5,
      });
      expect(res.status).toBe(403);
      expect(leaks(res.text)).toBe(false);
    });

    it("shows a non-member B's public card only, never a rating's text", async () => {
      // The average and the count are public directory numbers (AGENTS.md)
      const res = await call('alice', 'get', `/clubs/iso-${run}-b`);
      expect(res.status).toBe(200);
      expect(leaks(res.text)).toBe(false);
      expect(json<ClubDetailResponse>(res)).toMatchObject({
        myRole: null,
        myRating: null,
        rateBlockedReason: 'NOT_MEMBER',
        ratingCount: 1,
      });
      const directory = await call('alice', 'get', '/clubs?q=Club');
      expect(directory.status).toBe(200);
      expect(leaks(directory.text)).toBe(false);
    });

    it("does not count B's rating in A", async () => {
      const res = await call('alice', 'get', `/clubs/iso-${run}-a`);
      expect(json<ClubDetailResponse>(res)).toMatchObject({
        ratingCount: 0,
        ratingAverage: null,
        myRating: null,
      });
    });

    it("keeps B's session out of a non-member's own pages", async () => {
      for (const url of ['/me/sessions', '/me/notifications']) {
        const res = await call('alice', 'get', url);
        expect(res.status).toBe(200);
        expect(leaks(res.text)).toBe(false);
      }
      const mine = json<WorkspaceListResponse>(
        await call('alice', 'get', '/workspaces/mine'),
      );
      expect(JSON.stringify(mine)).not.toContain(ids.B);
      // The control: a member of B does see it
      expect(leaks((await call('both', 'get', '/me/sessions')).text)).toBe(
        true,
      );
    });
  });

  describe("B's PDF", () => {
    const content = (who: string) =>
      call(who, 'get', `/files/${ids.pdfB}/content`);

    it('is 404 for a non-member, with no signed link', async () => {
      const res = await content('alice');
      expect(res.status).toBe(404);
      expect(res.headers.location).toBeUndefined();
      expect(leaks(res.text)).toBe(false);
    });

    it.each(['bob', 'both'])("redirects B's member %s to it", async (who) => {
      expect((await content(who)).status).toBe(302);
    });

    it('cannot be completed or uploaded to by a non-member', async () => {
      for (const res of [
        await call('alice', 'post', `/files/${ids.pdfB}/complete`),
        await call('alice', 'post', '/files/uploads', {
          purpose: 'PAPER_PDF',
          contentType: 'application/pdf',
          sizeBytes: 1000,
          fileName: 'intruder.pdf',
          workspaceId: ids.B,
        }),
      ]) {
        expect(res.status).toBe(404);
        expect(leaks(res.text)).toBe(false);
      }
    });
  });

  // Last: nothing above may have changed anything of B's
  it("leaves B's data as it was", async () => {
    const workspaceId = ids.B!;
    const where = { where: { workspaceId } };
    expect(
      (await prisma.workspacePaper.findMany(where)).map((p) => p.id),
    ).toEqual([ids.paperB]);
    expect(await prisma.paperChat.count(where)).toBe(1);
    expect(await prisma.chatMessage.count(where)).toBe(2);
    expect(await prisma.paperSummary.count(where)).toBe(1);
    expect(await prisma.paperRating.count(where)).toBe(0);
    expect(
      (await prisma.paperNote.findMany(where))
        .map((n) => `${n.visibility} ${n.body} ${n.pinnedAt !== null}`)
        .sort(),
    ).toEqual([
      `PRIVATE My own note on ${MARKER} false`,
      `WORKSPACE Critique of ${MARKER} true`,
    ]);
    expect(
      await prisma.workspace.findUnique({ where: { id: workspaceId } }),
    ).toMatchObject({ name: 'Club B', joinPolicy: 'APPROVAL_REQUIRED' });
    expect(await prisma.clubSession.findMany(where)).toMatchObject([
      { id: ids.sessionB, title: `Meeting on ${MARKER}` },
    ]);
    expect(await prisma.clubRating.findMany(where)).toMatchObject([
      { userId: ids.bob, stars: 2 },
    ]);
    expect(
      (await prisma.membership.findMany(where))
        .map((m) => `${m.userId} ${m.role}`)
        .sort(),
    ).toEqual(
      [`${ids.boss} ADMIN`, `${ids.both} MEMBER`, `${ids.bob} MEMBER`].sort(),
    );
    expect(
      (await prisma.joinRequest.findMany(where))
        .map((r) => `${r.id} ${r.status}`)
        .sort(),
    ).toEqual(
      [`${ids.requestB} PENDING`, `${ids.approvedRequestB} APPROVED`].sort(),
    );
    expect(await prisma.invitation.findMany(where)).toMatchObject([
      { id: ids.invitationB },
    ]);
    expect(await prisma.storedFile.count(where)).toBe(1);
  });
});
