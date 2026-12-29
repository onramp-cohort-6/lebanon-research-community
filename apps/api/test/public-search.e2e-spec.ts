import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  searchSuggestResponseSchema,
  type ClubListResponse,
  type InstitutionListResponse,
  type PaperFeedResponse,
  type ResearcherListResponse,
  type SearchSuggestResponse,
} from '@repo/contracts';
import type { PrismaClient } from '@repo/db';
import { AiService } from '../src/ai/ai.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { SessionService } from '../src/auth/session.service';
import { CatalogService } from '../src/catalog/catalog.service';
import { PrismaService } from '../src/database/prisma.service';
import { MeiliClient } from '../src/search/meili.client';
import { PaperEmbeddingService } from '../src/search/paper-embedding.service';
import { QueryEmbeddingService } from '../src/search/query-embedding.service';
import { SearchDocumentsService } from '../src/search/search-documents.service';
import { SearchEngine } from '../src/search/search-engine';
import { SearchIndexService } from '../src/search/search-index.service';
import {
  MORE_UNAVAILABLE,
  SEARCH_ENGINE,
  SEARCH_KINDS,
} from '../src/search/search.constants';
import { ownerPrisma } from './owner-prisma';
import { indexed, limitedEngine, searchApp } from './search-fixtures';

// Public search with a real Meilisearch (task-111). The other e2e files search
// PostgreSQL only, which is also what this app falls back to.
jest.setTimeout(60_000);

describe('Public search (e2e)', () => {
  const run = randomUUID().slice(0, 8);
  const prefix = `e2e${run}`;
  // Made-up words of letters only, so nothing else in the database matches
  const letters = (text: string) =>
    text.replace(/\d/g, (d) => 'ghijklmnop'[Number(d)]!);
  const word = `zq${letters(run)}`;
  const secret = `vx${letters(randomUUID().slice(0, 8))}`; // only in club data
  const topic = `search-${run}`;

  let app: INestApplication<App>;
  let prisma: PrismaClient; // the owner: fixtures
  let search: Awaited<ReturnType<typeof limitedEngine>>;
  let index: SearchIndexService;
  let me: string;
  let cookie: string;
  let clubId: string;
  const papers: Record<string, string> = {};
  const institutions: Record<string, string> = {};

  const get = (path: string) =>
    request(app.getHttpServer()).get(path).set('Cookie', cookie);
  const list = async (query: Record<string, string>) =>
    (await get(`/papers?${new URLSearchParams(query).toString()}`).expect(200))
      .body as PaperFeedResponse;
  const names = (feed: PaperFeedResponse) =>
    feed.papers.map(
      (p) =>
        Object.entries(papers).find(([, id]) => id === p.id)?.[0] ?? p.title,
    );
  const find = async (q: string, more: Record<string, string> = {}) =>
    names(await list({ q, ...more }));

  const paper = async (
    label: string,
    data: Omit<Parameters<typeof prisma.paper.create>[0]['data'], 'doi'>,
  ) => {
    const row = await prisma.paper.create({
      data: {
        doi: `10.5555/search-${run}-${label.toLowerCase()}`,
        lookupStatus: 'FOUND',
        ...data,
      },
    });
    papers[label] = row.id;
  };

  beforeAll(async () => {
    prisma = ownerPrisma();
    search = await limitedEngine(prefix);
    app = await searchApp(prefix, search.engine);
    index = app.get(SearchIndexService);

    const user = await prisma.user.create({
      data: {
        email: `${run}@search-test.example`,
        name: 'Reader',
        onboardedAt: new Date(),
      },
    });
    me = user.id;
    cookie = `${SESSION_COOKIE_NAME}=${await app.get(SessionService).createSession(me)}`;

    for (const [label, status] of [
      ['listed', 'ACTIVE'],
      ['waiting', 'PENDING'],
    ] as const) {
      const row = await prisma.organization.create({
        data: {
          name: `University of ${label} ${word}`,
          shortName: `${label}${run}`,
          kind: 'UNIVERSITY',
          status,
        },
      });
      institutions[label] = row.id;
    }

    const { subtopics } = await prisma.topic.create({
      data: {
        slug: topic,
        name: topic,
        position: 1000,
        subtopics: { create: [{ slug: `${topic}-a`, name: 'A', position: 0 }] },
      },
      include: { subtopics: true },
    });
    await paper('rivers', {
      title: `Restoring Mediterranean rivers ${word}`,
      abstract: 'Sediment and floods.',
      year: 2020,
      citationCount: 5,
      authors: { create: [{ position: 0, name: 'Rania Haddad' }] },
      subtopics: { create: [{ subtopicId: subtopics[0]!.id }] },
    });
    await paper('forests', {
      title: `Cedar forests ${word}`,
      abstract: 'Trees that once stood near Mediterranean rivers.',
      year: 2024,
      citationCount: 90,
      authors: { create: [{ position: 0, name: 'Karim Saab' }] },
    });
    await paper('undated', { title: `Undated ${word}` });
    await paper('pending', {
      title: `Hidden ${word}`,
      lookupStatus: 'PENDING',
    });

    const club = await prisma.workspace.create({
      data: {
        slug: `search-${run}`,
        name: `Reading club ${word}`,
        kind: 'CLUB',
        joinPolicy: 'INVITE_ONLY',
      },
    });
    clubId = club.id;
    await prisma.membership.create({
      data: { workspaceId: clubId, userId: me, role: 'ADMIN' },
    });
    const pdf = await prisma.storedFile.create({
      data: {
        ownerId: me,
        workspaceId: clubId,
        purpose: 'PAPER_PDF',
        status: 'READY',
        objectKey: `paper-pdfs/${randomUUID()}.pdf`,
        contentType: 'application/pdf',
        sizeBytes: 1000,
        originalName: `${secret}.pdf`,
        uploadedAt: new Date(),
      },
    });
    const draft = await prisma.workspacePaper.create({
      data: {
        workspaceId: clubId,
        pdfFileId: pdf.id,
        title: `Draft ${word} ${secret}`,
      },
    });
    await prisma.paperNote.create({
      data: {
        workspaceId: clubId,
        workspacePaperId: draft.id,
        userId: me,
        visibility: 'WORKSPACE',
        body: `${secret} note`,
      },
    });
    await indexed(prisma);
  });

  // By what this run named its rows, never by an id that setup may not have
  // reached: Prisma reads `{ id: undefined }` as no filter at all
  afterAll(async () => {
    await prisma.workspace.deleteMany({
      where: { slug: { startsWith: `search-${run}` } },
    });
    await prisma.user.deleteMany({
      where: { email: { endsWith: `${run}@search-test.example` } },
    });
    await prisma.paper.deleteMany({
      where: { doi: { startsWith: `10.5555/search-${run}` } },
    });
    await prisma.organization.deleteMany({
      where: { name: { endsWith: ` ${word}` } },
    });
    await prisma.topic.deleteMany({ where: { slug: topic } });
    // Not there when setup failed, for example without MEILI_URL
    await (app as typeof app | undefined)?.close();
    await (search as typeof search | undefined)?.cleanUp();
    await prisma.$disconnect();
  });

  describe('papers', () => {
    it('finds a title and an author despite a typo', async () => {
      expect(await find(`meditteranean ${word}`)).toEqual([
        'rivers',
        'forests',
      ]);
      expect(await find(`rania hadad ${word}`)).toEqual(['rivers']);
    });

    it('needs every word, and understands phrases and excluded words', async () => {
      expect(await find(`cedar ${word}`)).toEqual(['forests']);
      expect(await find(`cedar floods ${word}`)).toEqual([]);
      // A dash between words, as in a pasted title, excludes nothing
      expect(await find(`${word} - mediterranean rivers`)).toEqual(
        await find(`${word} mediterranean rivers`),
      );
      const away = jest.spyOn(search.engine, 'search').mockResolvedValue(null);
      try {
        expect(await find(`${word} - cedar`)).toEqual(['forests']);
      } finally {
        away.mockRestore();
      }
      expect(await find(`"mediterranean rivers" ${word}`)).toEqual([
        'rivers',
        'forests',
      ]);
      expect((await find(`${word} -cedar`)).sort()).toEqual([
        'rivers',
        'undated',
      ]);
      // OR is not in Meilisearch: PostgreSQL answers
      expect((await find(`floods ${word} OR trees ${word}`)).sort()).toEqual([
        'forests',
        'rivers',
      ]);
    });

    it('sorts by year or citations, unknown last, and filters by topic', async () => {
      const order = ['forests', 'rivers', 'undated'];
      expect(await find(word, { sort: 'new' })).toEqual(order);
      expect(await find(word, { sort: 'cited' })).toEqual(order);
      expect(await find(word, { topic })).toEqual(['rivers']);
    });

    it('pages through every paper once', async () => {
      await prisma.paper.createMany({
        data: Array.from({ length: 45 }, (_, n) => ({
          doi: `10.5555/search-${run}-page-${n}`,
          title: `Paging ${word}`,
          lookupStatus: 'FOUND',
        })),
      });
      await indexed(prisma);
      for (const sort of [undefined, 'new']) {
        const seen: string[] = [];
        let cursor: string | null = null;
        do {
          const feed = await list({
            q: `paging ${word}`,
            ...(sort && { sort }),
            ...(cursor && { cursor }),
          });
          seen.push(...feed.papers.map((p) => p.id));
          cursor = feed.nextCursor;
        } while (cursor && seen.length < 100);
        expect(seen).toHaveLength(45);
        expect(new Set(seen).size).toBe(45);
      }
    });

    it('follows an edit, a new lookup result and a deletion', async () => {
      await prisma.paper.update({
        where: { id: papers.undated },
        data: { title: `Glaciers ${word}` },
      });
      await prisma.paper.update({
        where: { id: papers.pending },
        data: { lookupStatus: 'FOUND' },
      });
      await paper('gone', { title: `Vanishing ${word}` });
      await indexed(prisma);
      expect(await find(`glaciers ${word}`)).toEqual(['undated']);
      expect(await find(`undated ${word}`)).toEqual([]);
      expect(await find(`hidden ${word}`)).toEqual(['pending']);
      expect(await find(`vanishing ${word}`)).toEqual(['gone']);

      // Not shown even before the index hears of it
      await prisma.paper.delete({ where: { id: papers.gone } });
      expect(await find(`vanishing ${word}`)).toEqual([]);
      await indexed(prisma);
      const hashes = await search.engine.hashes('PAPER', [papers.gone!]);
      expect(hashes.size).toBe(0);
    });
  });

  // The fake AI's vectors are close when two texts share words, so "close in
  // meaning" here is a search with most of a paper's words and one it lacks
  describe('papers by meaning', () => {
    const idea = `restoring mediterranean rivers ${word} sediment elsewhere`;
    let embed: jest.SpyInstance;

    beforeAll(async () => {
      const mine = await prisma.paper.findMany({
        where: { doi: { startsWith: `10.5555/search-${run}` } },
        select: { id: true },
      });
      await app
        .get(PaperEmbeddingService)
        .embedPending(mine.map((row) => row.id));
      await indexed(prisma);
      embed = jest.spyOn(app.get(AiService), 'embed');
    });
    beforeEach(() => embed.mockClear());
    afterAll(async () => {
      embed.mockRestore();
      await prisma.$executeRaw`DELETE FROM search_query_embedding WHERE model = 'fake'`;
    });

    it('finds a paper that lacks a word of the search, only when asked', async () => {
      expect(await find(idea)).toEqual([]);
      expect(embed).not.toHaveBeenCalled();
      expect((await find(idea, { meaning: 'true' }))[0]).toBe('rivers');
      expect(embed).toHaveBeenCalledTimes(1);
    });

    it('takes a repeated search from the cache, for anyone', async () => {
      await find(idea, { meaning: 'true' });
      embed.mockClear();
      const other = `  ${idea.toUpperCase()} `;
      expect((await find(other, { meaning: 'true' }))[0]).toBe('rivers');
      expect(embed).not.toHaveBeenCalled();
      // What is stored cannot be read as the text
      const rows = await prisma.$queryRaw<object[]>`
        SELECT encode(query_hash, 'escape') AS hash, model FROM search_query_embedding WHERE model = 'fake'`;
      expect(rows).toHaveLength(1);
      expect(JSON.stringify(rows)).not.toContain('rivers');
    });

    it('keeps to the topic filter', async () => {
      expect(await find(idea, { meaning: 'true', topic })).toEqual(['rivers']);
    });

    it('makes no AI call for exact words or a chosen order', async () => {
      await find(`"cedar forests" ${word}`, { meaning: 'true' });
      await find(`forests ${word} -pine`, { meaning: 'true' });
      await find(`forests ${word}`, { meaning: 'true', sort: 'new' });
      expect(embed).not.toHaveBeenCalled();
      // A dash between words is not an excluded word
      await find(`cedar - forests ${word}`, { meaning: 'true' });
      expect(embed).toHaveBeenCalledTimes(1);
    });

    it('answers by keyword when the AI fails', async () => {
      embed.mockRejectedValueOnce(new Error('the AI is down'));
      expect(await find(`cedar forests ${word}`, { meaning: 'true' })).toEqual([
        'forests',
      ]);
      expect(embed).toHaveBeenCalledTimes(1);
    });

    it('keeps the kind of list of the first page', async () => {
      const text = `outage${letters(run)}`;
      await prisma.paper.createMany({
        data: Array.from({ length: 25 }, (_, n) => ({
          doi: `10.5555/search-${run}-mode-${n}`,
          title: `Mode ${text}`,
          lookupStatus: 'FOUND',
        })),
      });
      await indexed(prisma);
      const query = { q: `mode ${text}`, meaning: 'true' };
      embed.mockRejectedValueOnce(new Error('the AI is down'));
      const first = await list(query); // by keyword only
      embed.mockClear();
      const second = await list({ ...query, cursor: first.nextCursor! });
      expect(embed).not.toHaveBeenCalled(); // the AI is back, and not asked
      const ids = [...first.papers, ...second.papers].map((p) => p.id);
      expect(ids).toHaveLength(25);
      expect(new Set(ids).size).toBe(25);

      // The other way round: a list by meaning does not go on without it
      const mixed = await list(query);
      const queries = jest
        .spyOn(app.get(QueryEmbeddingService), 'vectorOf')
        .mockResolvedValueOnce(null);
      await get(
        `/papers?${new URLSearchParams({ ...query, cursor: mixed.nextCursor! }).toString()}`,
      ).expect(503);
      queries.mockRestore();
    });

    it('makes a new vector when the text of a paper changes', async () => {
      const vector = async () =>
        (
          await prisma.$queryRaw<{ v: string | null }[]>`
            SELECT embedding::text AS v FROM paper WHERE id = ${papers.rivers}::uuid`
        )[0]!.v;
      const before = await vector();
      expect(before).not.toBeNull();
      await prisma.paper.update({
        where: { id: papers.rivers },
        data: { venue: 'Another venue' },
      });
      expect(await vector()).toBe(before);
      await prisma.paper.update({
        where: { id: papers.rivers },
        data: { abstract: 'Sediment, floods and dams.' },
      });
      expect(await vector()).toBeNull();
      await app.get(PaperEmbeddingService).embedPending([papers.rivers!]);
      expect(await vector()).not.toBe(before);
    });

    it('forgets a search nobody made for 30 days, and keeps one in use', async () => {
      const age = (days: number) =>
        prisma.$executeRaw`
          UPDATE search_query_embedding
             SET last_used_at = now() - make_interval(days => ${days}::int)
           WHERE model = 'fake'`;
      const count = () =>
        prisma.searchQueryEmbedding.count({ where: { model: 'fake' } });
      const queries = app.get(QueryEmbeddingService);
      await age(29);
      await find(idea, { meaning: 'true' }); // used: it counts from today
      await prisma.$executeRaw`
        UPDATE search_query_embedding SET last_used_at = last_used_at - interval '29 days'
         WHERE model = 'fake'`;
      await queries.forgetUnused();
      expect(await count()).toBe(1);
      await age(31);
      await queries.forgetUnused();
      expect(await count()).toBe(0);
    });
  });

  describe('people', () => {
    const people: Record<string, string> = {};
    const person = async (
      label: string,
      name: string,
      more: Partial<Parameters<typeof prisma.user.create>[0]['data']> = {},
    ) => {
      const row = await prisma.user.create({
        data: {
          email: `${label}-${run}@search-test.example`,
          name,
          onboardedAt: new Date(),
          ...more,
        },
      });
      people[label] = row.id;
    };
    const search = async (query: Record<string, string>) =>
      (
        await get(
          `/researchers?${new URLSearchParams(query).toString()}`,
        ).expect(200)
      ).body as ResearcherListResponse;
    const findPeople = async (query: Record<string, string>) =>
      (await search(query)).researchers.map(
        (r) => Object.entries(people).find(([, id]) => id === r.id)?.[0],
      );

    beforeAll(async () => {
      const subtopic = await prisma.subtopic.findFirstOrThrow({
        where: { slug: `${topic}-a` },
      });
      await person('layla', `Layla Haddad ${word}`, {
        profile: {
          create: { headline: 'Marine geology', city: 'Beirut' },
        },
        interests: { create: [{ subtopicId: subtopic.id }] },
        affiliations: {
          create: [{ organizationId: institutions.listed!, isPrimary: true }],
        },
      });
      await person('omar', `Omar Saab ${word}`, {
        profile: { create: { city: 'Paris', isAbroad: true } },
      });
      await person('hidden', `Hidden Haddad ${word}`, { onboardedAt: null });
      await indexed(prisma);
    });

    it('finds a name despite a typo or another spelling', async () => {
      expect(await findPeople({ q: `layla hadad ${word}` })).toEqual(['layla']);
      expect(await findPeople({ q: `Leila ${word}` })).toEqual(['layla']);
      expect(await findPeople({ q: `geology ${word}` })).toEqual(['layla']);
      expect(await findPeople({ q: `hidden ${word}` })).toEqual([]);
    });

    it('applies every filter to a search', async () => {
      const both = { q: word };
      expect((await findPeople(both)).sort()).toEqual(['layla', 'omar']);
      expect(await findPeople({ ...both, city: 'BEIRUT' })).toEqual(['layla']);
      expect(await findPeople({ ...both, location: 'ABROAD' })).toEqual([
        'omar',
      ]);
      expect(await findPeople({ ...both, subtopic: `${topic}-a` })).toEqual([
        'layla',
      ]);
      expect(
        await findPeople({ ...both, organizationId: institutions.listed! }),
      ).toEqual(['layla']);
      expect(await findPeople({ ...both, verifiedOnly: 'true' })).toEqual([]);
      await prisma.achievement.create({
        data: {
          userId: people.omar!,
          organizationId: institutions.listed!,
          type: 'PUBLICATION',
          title: 'A checked paper',
          year: 2024,
          status: 'VERIFIED',
          submittedAt: new Date(),
          reviewedAt: new Date(),
        },
      });
      await indexed(prisma);
      expect(await findPeople({ ...both, verifiedOnly: 'true' })).toEqual([
        'omar',
      ]);
      // A quote in a value cannot add a condition
      expect(await findPeople({ ...both, city: 'x" OR abroad = "' })).toEqual(
        [],
      );
    });

    it('follows a new name of the institution', async () => {
      const name = `Renamed${letters(run)}`;
      expect(await findPeople({ q: `layla ${name}` })).toEqual([]);
      await prisma.organization.update({
        where: { id: institutions.listed },
        data: { shortName: name },
      });
      await indexed(prisma);
      expect(await findPeople({ q: `layla ${name}` })).toEqual(['layla']);
    });

    it('pages through everyone once', async () => {
      await prisma.user.createMany({
        data: Array.from({ length: 25 }, (_, n) => ({
          email: `page-${n}-${run}@search-test.example`,
          name: `Paging ${word}`,
          onboardedAt: new Date(),
        })),
      });
      await indexed(prisma);
      const first = await search({ q: `paging ${word}` });
      expect(first.total).toBe(25);
      const second = await search({
        q: `paging ${word}`,
        cursor: first.nextCursor!,
      });
      expect(second.nextCursor).toBeNull();
      const all = [...first.researchers, ...second.researchers];
      expect(new Set(all.map((r) => r.id)).size).toBe(25);

      const away = jest
        .spyOn(app.get<SearchEngine>(SEARCH_ENGINE), 'search')
        .mockResolvedValue(null);
      await get(
        `/researchers?${new URLSearchParams({ q: `paging ${word}`, cursor: first.nextCursor! }).toString()}`,
      ).expect(503);
      away.mockRestore();
    });
  });

  describe('clubs', () => {
    const clubs: Record<string, string> = {};
    const findClubs = async (query: Record<string, string>) => {
      const { body } = (await get(
        `/clubs?${new URLSearchParams(query).toString()}`,
      ).expect(200)) as { body: unknown };
      const list = body as ClubListResponse;
      expect(list.total).toBe(list.clubs.length);
      return list.clubs.map(
        (c) => Object.entries(clubs).find(([, id]) => id === c.id)?.[0],
      );
    };

    beforeAll(async () => {
      clubs.mine = clubId;
      for (const [label, name, description] of [
        ['astro', `Astronomy evenings ${word}`, 'Stars'],
        ['ocean', `Ocean circle ${word}`, 'Also some astronomy'],
      ] as const) {
        const row = await prisma.workspace.create({
          data: {
            slug: `search-${run}-${label}`,
            name,
            description,
            kind: 'CLUB',
            joinPolicy: 'OPEN',
          },
        });
        clubs[label] = row.id;
      }
      await indexed(prisma);
    });
    afterAll(async () => {
      await prisma.workspace.deleteMany({
        where: { slug: { startsWith: `search-${run}-` } },
      });
    });

    it('finds a club despite a typo, its name before its description', async () => {
      expect(await findClubs({ q: `astronmy ${word}` })).toEqual([
        'astro',
        'ocean',
      ]);
    });

    it('does not list every club for only an excluded word', async () => {
      const { body } = (await get('/clubs?q=-pine&sort=newest').expect(
        200,
      )) as {
        body: unknown;
      };
      const found = (body as ClubListResponse).clubs.map((c) => c.id);
      expect(found).not.toContain(clubs.astro);
    });

    it('applies the filters, also the one that depends on who asks', async () => {
      expect((await findClubs({ q: word })).sort()).toEqual([
        'astro',
        'mine',
        'ocean',
      ]);
      expect((await findClubs({ q: word, joinable: 'true' })).sort()).toEqual([
        'astro',
        'ocean',
      ]);
      expect(await findClubs({ q: word, joinPolicy: 'INVITE_ONLY' })).toEqual([
        'mine',
      ]);
      expect(await findClubs({ q: word, sort: 'newest' })).toEqual([
        'ocean',
        'astro',
        'mine',
      ]);
    });
  });

  describe('institutions', () => {
    const findInstitutions = async (q: string) => {
      const { body } = (await get(
        `/institutions?${new URLSearchParams({ q }).toString()}`,
      ).expect(200)) as { body: unknown };
      return (body as InstitutionListResponse).institutions.map((i) => i.id);
    };

    it('finds a listed one despite a typo, never a waiting request', async () => {
      expect(await findInstitutions(`universty ${word}`)).toEqual([
        institutions.listed,
      ]);
      await prisma.organization.update({
        where: { id: institutions.waiting },
        data: { status: 'ACTIVE' },
      });
      await indexed(prisma);
      expect(await findInstitutions(`waiting ${word}`)).toEqual([
        institutions.waiting,
      ]);
    });

    it('still lists them all without a search', async () => {
      const { body } = (await get('/institutions').expect(200)) as {
        body: unknown;
      };
      const all = (body as InstitutionListResponse).institutions;
      expect(all.map((i) => i.id)).toContain(institutions.listed);
    });
  });

  describe('results as you type', () => {
    const suggest = async (q: string) =>
      (
        await get(
          `/search/suggest?${new URLSearchParams({ q }).toString()}`,
        ).expect(200)
      ).body as SearchSuggestResponse;

    it('gives a few of each kind for the start of a word, with no AI call', async () => {
      const embed = jest.spyOn(app.get(AiService), 'embed');
      const found = await suggest(word.slice(0, -2));
      expect(embed).not.toHaveBeenCalled();
      embed.mockRestore();
      expect(found.papers.length).toBeGreaterThan(0);
      expect(found.papers.length).toBeLessThanOrEqual(4);
      expect(found.people).toHaveLength(3);
      expect(found.clubs.map((c) => c.id)).toEqual([clubId]);
      expect(found.institutions.length).toBeGreaterThan(0);
      expect(searchSuggestResponseSchema.parse(found)).toEqual(found);
    });

    it('shows nobody who is hidden', async () => {
      expect((await suggest(`hidden ${word}`)).people).toEqual([]);
    });

    it('answers while Meilisearch is away, and refuses one letter', async () => {
      const away = jest.spyOn(search.engine, 'search').mockResolvedValue(null);
      try {
        const found = await suggest(`layla ${word}`);
        expect(found.people).toHaveLength(1);
      } finally {
        away.mockRestore();
      }
      await get('/search/suggest?q=a').expect(400);
      await request(app.getHttpServer())
        .get('/search/suggest?q=layla')
        .expect(401);
    });
  });

  it('finds people, clubs and institutions while Meilisearch is away', async () => {
    const away = jest.spyOn(search.engine, 'search').mockResolvedValue(null);
    try {
      for (const path of [
        `/researchers?q=layla%20${word}`,
        `/clubs?q=${encodeURIComponent(`Reading club ${word}`)}`,
        `/institutions?q=listed%20${word}`,
      ]) {
        const { body } = (await get(path).expect(200)) as { body: unknown };
        const [found] = Object.values(body as Record<string, unknown>).filter(
          Array.isArray,
        ) as unknown[][];
        expect(found).toHaveLength(1);
      }
    } finally {
      away.mockRestore();
    }
  });

  it('never copies anything private into an index', async () => {
    for (const kind of SEARCH_KINDS) {
      const { hits } = await search.client.request<{ hits: unknown[] }>(
        'POST',
        `/indexes/${search.engine.indexName(kind)}/search`,
        { q: secret, matchingStrategy: 'all' },
      );
      expect(hits).toEqual([]);
    }
    // Emails are on the person's row: only the fields we name may be copied
    const { results } = await search.client.request<{ results: object[] }>(
      'POST',
      `/indexes/${search.engine.indexName('PERSON')}/documents/fetch`,
      { ids: [me] },
    );
    expect(results).toHaveLength(1);
    expect(JSON.stringify(results)).not.toContain('@');
  });

  it('answers from PostgreSQL when Meilisearch is away, and loses no change', async () => {
    const dead = new SearchEngine(
      new MeiliClient('http://127.0.0.1:9', 'none'),
      prefix,
    );
    const db = app.get(PrismaService);
    const catalog = new CatalogService(
      db,
      dead,
      app.get(QueryEmbeddingService),
    );
    const q = `away${letters(run)}`;
    await prisma.paper.createMany({
      data: Array.from({ length: 25 }, (_, n) => ({
        doi: `10.5555/search-${run}-away-${n}`,
        title: q,
        lookupStatus: 'FOUND',
      })),
    });
    await indexed(prisma);
    const first = await catalog.list(me, { q });
    const rest = await catalog.list(me, { q, cursor: first.nextCursor! });
    const ids = [...first.papers, ...rest.papers].map((p) => p.id);
    expect(new Set(ids).size).toBe(25);

    // A list that Meilisearch began has another order: it is not continued,
    // or papers would repeat and others be missing
    const page = await list({ q });
    await expect(
      catalog.list(me, { q, cursor: page.nextCursor! }),
    ).rejects.toThrow(MORE_UNAVAILABLE);

    const stuck = new SearchIndexService(
      db,
      new SearchDocumentsService(db),
      app.get(QueryEmbeddingService),
      dead,
    );
    const deletes = jest.spyOn(db, '$executeRaw');
    await expect(stuck.sync()).resolves.toBe(0);
    expect(deletes).not.toHaveBeenCalled();
    deletes.mockRestore();
  });

  it('repairs an index that lost, kept or changed a document', async () => {
    const stale = randomUUID();
    await search.engine.apply(
      'PAPER',
      [
        {
          id: stale,
          title: `Ghost ${word}`,
          hash: 'x',
          _vectors: { paper: null },
        },
        {
          id: papers.forests!,
          title: `Wrong ${word}`,
          topics: [topic],
          hash: 'x',
          _vectors: { paper: null },
        },
      ],
      [papers.rivers!],
    );
    expect(await find(`rivers ${word}`)).toEqual([]);
    // The index says it is in the topic, PostgreSQL that it is not
    expect(await find(`wrong ${word}`)).toEqual(['forests']);
    expect(await find(`wrong ${word}`, { topic })).toEqual([]);

    expect(await index.repair('PAPER')).toBeGreaterThanOrEqual(3);
    await indexed(prisma);
    expect(await find(`rivers ${word}`)).toEqual(['rivers', 'forests']);
    expect((await search.engine.hashes('PAPER', [stale])).size).toBe(0);
    expect(await index.repair('PAPER')).toBe(0);
  });

  it('rebuilds an index while searches go on', async () => {
    let searches = 0;
    let done = false;
    const rebuild = index.rebuild('PAPER').finally(() => (done = true));
    while (!done) {
      expect(
        await search.engine.search({ kind: 'PAPER', q: word, limit: 50 }),
      ).toMatchObject({
        ids: expect.arrayContaining([papers.rivers]) as unknown,
      });
      searches++;
    }
    expect(await rebuild).toBeGreaterThan(0);
    expect(searches).toBeGreaterThan(0);
  });
});
