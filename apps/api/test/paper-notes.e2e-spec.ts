import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  PaperNoteListResponse,
  PaperNoteResponse,
  WorkspacePaperListResponse,
} from '@repo/contracts';
import type { PrismaClient } from '@repo/db';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { PrismaService } from '../src/database/prisma.service';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { ownerPrisma } from './owner-prisma';

// Paper notes and the pinned critique through the real API and Postgres
// (task-31): who sees, edits, deletes and pins what.
jest.setTimeout(30_000);

describe('Paper notes (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient; // the owner: fixtures and checks
  const run = randomUUID().slice(0, 8);
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  const people = ['admin', 'mod', 'mona', 'mira', 'outsider'];

  const person = async (label: string) => {
    const u = await prisma.user.create({
      data: {
        email: `${label}-${run}@notes-test.example`,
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
    members: Record<string, 'MEMBER' | 'MODERATOR' | 'ADMIN'>,
  ) => {
    const w = await prisma.workspace.create({
      data: {
        slug: `notes-${run}-${label.toLowerCase()}`,
        name: `Club ${label}`,
        kind: 'CLUB',
        joinPolicy: 'APPROVAL_REQUIRED',
      },
    });
    ids[label] = w.id;
    await prisma.membership.createMany({
      data: Object.entries(members).map(([who, role]) => ({
        workspaceId: w.id,
        userId: ids[who]!,
        role,
      })),
    });
  };
  let papers = 0;
  const paper = async (clubLabel = 'A') => {
    const p = await prisma.paper.create({
      data: { title: `Notes ${run}`, doi: `10.1000/notes-${run}-${papers++}` },
    });
    const wp = await prisma.workspacePaper.create({
      data: { workspaceId: ids[clubLabel]!, paperId: p.id },
    });
    return wp.id;
  };

  const call = (
    who: string,
    method: 'get' | 'post' | 'patch' | 'put' | 'delete',
    paperId: string,
    path = '',
    clubLabel = 'A',
  ) =>
    request(app.getHttpServer())
      [method](`/workspaces/${ids[clubLabel]}/papers/${paperId}/notes${path}`)
      .set('Cookie', cookies[who]!);
  const write = async (
    who: string,
    paperId: string,
    body: string,
    extra: Record<string, unknown> = { visibility: 'WORKSPACE' },
  ) =>
    (
      await call(who, 'post', paperId)
        .send({ body, ...extra })
        .expect(201)
    ).body as PaperNoteResponse;
  const list = async (who: string, paperId: string, query = '') =>
    (await call(who, 'get', paperId, query).expect(200))
      .body as PaperNoteListResponse;
  const bodies = (l: PaperNoteListResponse) => l.notes.map((n) => n.body);
  const row = (id: string) =>
    prisma.paperNote.findUniqueOrThrow({ where: { id } });

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();
    for (const label of people) await person(label);
    await club('A', {
      admin: 'ADMIN',
      mod: 'MODERATOR',
      mona: 'MEMBER',
      mira: 'MEMBER',
    });
    await club('B', { outsider: 'ADMIN', mona: 'MEMBER' });
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({
      where: { slug: { startsWith: `notes-${run}-` } },
    });
    await prisma.paper.deleteMany({
      where: { doi: { startsWith: `10.1000/notes-${run}-` } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: people.map((p) => ids[p]!) } },
    });
    await app.close();
  });

  describe('privacy', () => {
    it('shows a private note to its author only, not even to a moderator or admin (AC 1)', async () => {
      const p = await paper();
      const secret = await write('mona', p, 'my doubts', {
        visibility: 'PRIVATE',
      });
      expect(bodies(await list('mona', p))).toEqual(['my doubts']);
      for (const who of ['mira', 'mod', 'admin']) {
        expect(bodies(await list(who, p))).toEqual([]);
        await call(who, 'patch', p, `/${secret.id}`)
          .send({ body: 'x' })
          .expect(404);
        await call(who, 'delete', p, `/${secret.id}`).expect(404);
        await call(who, 'post', p)
          .send({ body: 'x', parentId: secret.id })
          .expect(404);
      }
      await call('admin', 'put', p, `/${secret.id}/pin`).expect(404);
      expect((await row(secret.id)).body).toBe('my doubts');
    });

    it('is enforced by the database too, for a query that forgets the author', async () => {
      const p = await paper();
      const secret = await write('mona', p, 'hidden', {
        visibility: 'PRIVATE',
      });
      const shared = await write('mona', p, 'open');
      const app_ = app.get(PrismaService);
      const seen = (who: string, clubLabel = 'A') =>
        app_.forWorkspace(ids[clubLabel]!, ids[who]!, async (tx) =>
          (await tx.paperNote.findMany({ where: { workspacePaperId: p } })).map(
            (n) => n.body,
          ),
        );
      expect((await seen('mona')).sort()).toEqual(['hidden', 'open']);
      expect(await seen('admin')).toEqual(['open']);
      expect(await seen('outsider')).toEqual([]);
      expect(await seen('mona', 'B')).toEqual([]);
      const change = (who: string, id: string) =>
        app_.forWorkspace(ids.A!, ids[who]!, (tx) =>
          tx.paperNote.updateMany({ where: { id }, data: { body: 'changed' } }),
        );
      expect(await change('admin', secret.id)).toEqual({ count: 0 });
      expect(await change('mira', shared.id)).toEqual({ count: 0 });
      // Nor can a member write a note in someone else's name
      await expect(
        app_.forWorkspace(ids.A!, ids.mira!, (tx) =>
          tx.paperNote.create({
            data: {
              workspaceId: ids.A!,
              workspacePaperId: p,
              userId: ids.mona!,
              visibility: 'WORKSPACE',
              body: 'forged',
            },
          }),
        ),
      ).rejects.toThrow(/row-level security/i);
    });

    it('is 404 for a non-member and for a paper or note of another club', async () => {
      const p = await paper();
      const other = await paper('B');
      const note = await write('mira', p, 'in A');
      await call('outsider', 'get', p).expect(404);
      await call('mona', 'get', p, '', 'B').expect(404);
      await call('mona', 'get', other).expect(404);
      await call('mona', 'post', other)
        .send({ body: 'x', visibility: 'WORKSPACE' })
        .expect(404);
      await call('outsider', 'delete', other, `/${note.id}`, 'B').expect(404);
      await call('outsider', 'put', other, `/${note.id}/pin`, 'B').expect(404);
      // Nor through another paper of the same club
      await call('mira', 'delete', await paper(), `/${note.id}`).expect(404);
    });

    it('counts on the library only the notes the caller can see', async () => {
      const p = await paper();
      await write('mona', p, 'private', { visibility: 'PRIVATE' });
      const shared = await write('mona', p, 'shared');
      await write('mira', p, 'reply', { parentId: shared.id });
      const gone = await write('mira', p, 'gone');
      await call('mira', 'delete', p, `/${gone.id}`).expect(204);
      const count = async (who: string) => {
        const res = await request(app.getHttpServer())
          .get(`/workspaces/${ids.A}/papers`)
          .set('Cookie', cookies[who]!)
          .expect(200);
        return (res.body as WorkspacePaperListResponse).papers.find(
          (x) => x.id === p,
        )!.noteCount;
      };
      expect(await count('mona')).toBe(3);
      expect(await count('admin')).toBe(2);
    });
  });

  describe('writing', () => {
    it('creates a note on a passage, and a reply that takes its visibility', async () => {
      const p = await paper();
      const note = await write('mona', p, '  about this  ', {
        visibility: 'PRIVATE',
        paragraphId: 's2p3',
      });
      expect(note).toMatchObject({
        body: 'about this',
        paragraphId: 's2p3',
        visibility: 'PRIVATE',
        author: { id: ids.mona, name: 'mona' },
        isPinned: false,
        isDeleted: false,
        editedAt: null,
      });
      const reply = await write('mona', p, 'more', { parentId: note.id });
      expect(reply).toMatchObject({
        visibility: 'PRIVATE',
        parentId: note.id,
      });
      expect(bodies(await list('mira', p))).toEqual([]);
      expect((await list('mona', p)).notes[0]!.replies).toMatchObject([
        { id: reply.id },
      ]);
      // One level deep
      await call('mona', 'post', p)
        .send({ body: 'x', parentId: reply.id })
        .expect(400);
    });

    it('refuses an empty or too long body, a bad passage, and a reply that sets its visibility', async () => {
      const p = await paper();
      const visibility = 'WORKSPACE';
      for (const body of [
        { body: '   ', visibility },
        { body: 'x'.repeat(5001), visibility },
        { body: 'x' },
        { body: 'x', visibility, paragraphId: 'nope' },
        { body: 'x', visibility, parentId: randomUUID() },
      ]) {
        await call('mona', 'post', p).send(body).expect(400);
      }
    });

    it('lets only the author edit, and marks the note edited', async () => {
      const p = await paper();
      const note = await write('mona', p, 'first');
      for (const who of ['mira', 'mod', 'admin']) {
        await call(who, 'patch', p, `/${note.id}`)
          .send({ body: 'x' })
          .expect(403);
      }
      const res = await call('mona', 'patch', p, `/${note.id}`)
        .send({ body: 'second' })
        .expect(200);
      const edited = res.body as PaperNoteResponse;
      expect(edited.body).toBe('second');
      expect(edited.editedAt).not.toBeNull();
    });

    it('pages top-level notes newest first, each once', async () => {
      const p = await paper();
      const at = Date.now();
      // Same time on purpose: the id breaks the tie
      await prisma.paperNote.createMany({
        data: Array.from({ length: 25 }, (_, i) => ({
          workspaceId: ids.A!,
          workspacePaperId: p,
          userId: ids.mona!,
          visibility: 'WORKSPACE',
          body: `n${i}`,
          createdAt: new Date(at - Math.floor(i / 10) * 1000),
        })),
      });
      const first = await list('mira', p);
      expect(first.notes).toHaveLength(20);
      const second = await list('mira', p, `?cursor=${first.nextCursor}`);
      expect(second.notes).toHaveLength(5);
      expect(second.nextCursor).toBeNull();
      expect(new Set([...bodies(first), ...bodies(second)]).size).toBe(25);
      await call('mira', 'get', p, '?cursor=bad').expect(400);
    });
  });

  describe('deleting', () => {
    it('lets the author, a moderator and an admin delete a shared note, not another member', async () => {
      const p = await paper();
      for (const who of ['mona', 'mod', 'admin']) {
        const note = await write('mona', p, `by ${who}`);
        await call('mira', 'delete', p, `/${note.id}`).expect(403);
        await call(who, 'delete', p, `/${note.id}`).expect(204);
        await call(who, 'delete', p, `/${note.id}`).expect(404);
        expect((await row(note.id)).body).toBe('');
      }
      expect(bodies(await list('mona', p))).toEqual([]);
    });

    it('keeps the replies under a blank line, and drops the line with the last reply', async () => {
      const p = await paper();
      const note = await write('mona', p, 'regret this', {
        visibility: 'WORKSPACE',
        paragraphId: 's1p1',
      });
      const reply = await write('mira', p, 'my answer', { parentId: note.id });
      await call('mod', 'delete', p, `/${note.id}`).expect(204);
      const after = await list('mona', p);
      expect(after.notes).toMatchObject([
        {
          id: note.id,
          isDeleted: true,
          author: null,
          body: '',
          paragraphId: null,
          replies: [{ body: 'my answer', author: { name: 'mira' } }],
        },
      ]);
      expect(JSON.stringify(await row(note.id))).not.toContain('regret');
      // No edit and no new reply on a deleted note
      await call('mona', 'patch', p, `/${note.id}`)
        .send({ body: 'back' })
        .expect(404);
      await call('mona', 'post', p)
        .send({ body: 'x', parentId: note.id })
        .expect(404);
      await call('mira', 'delete', p, `/${reply.id}`).expect(204);
      expect((await list('mona', p)).notes).toEqual([]);
    });

    it('goes with its paper', async () => {
      const p = await paper();
      const note = await write('mona', p, 'x');
      await write('mira', p, 'y', { parentId: note.id });
      await request(app.getHttpServer())
        .delete(`/workspaces/${ids.A}/papers/${p}`)
        .set('Cookie', cookies.mod!)
        .expect(204);
      expect(
        await prisma.paperNote.count({ where: { workspacePaperId: p } }),
      ).toBe(0);
    });
  });

  describe('the pinned critique', () => {
    it('is pinned by a moderator or admin only, one per paper (AC 2)', async () => {
      const p = await paper();
      const a = await write('mona', p, 'critique a');
      const b = await write('mira', p, 'critique b');
      await call('mona', 'put', p, `/${a.id}/pin`).expect(403);
      await call('mod', 'put', p, `/${a.id}/pin`).expect(204);
      await call('mod', 'put', p, `/${a.id}/pin`).expect(204); // again: no change
      let now = await list('mira', p);
      expect(now.pinned).toMatchObject({ id: a.id, isPinned: true });
      expect(bodies(now)).toEqual(['critique b']); // not twice

      // Pinning another replaces it
      await call('admin', 'put', p, `/${b.id}/pin`).expect(204);
      now = await list('mira', p);
      expect(now.pinned?.id).toBe(b.id);
      expect(bodies(now)).toEqual(['critique a']);

      await call('mira', 'delete', p, `/${b.id}/pin`).expect(403);
      await call('mod', 'delete', p, `/${b.id}/pin`).expect(204);
      await call('mod', 'delete', p, `/${b.id}/pin`).expect(404);
      expect((await list('mira', p)).pinned).toBeNull();
    });

    it('cannot be a private note or a reply', async () => {
      const p = await paper();
      const mine = await write('mod', p, 'private', { visibility: 'PRIVATE' });
      const top = await write('mona', p, 'top');
      const reply = await write('mona', p, 'reply', { parentId: top.id });
      // A refused pin leaves the current one in place
      await call('mod', 'put', p, `/${top.id}/pin`).expect(204);
      await call('mod', 'put', p, `/${mine.id}/pin`).expect(409);
      await call('mod', 'put', p, `/${reply.id}/pin`).expect(409);
      expect((await list('mona', p)).pinned?.id).toBe(top.id);
    });

    it('stays pinned when its author edits it, marked edited', async () => {
      const p = await paper();
      const note = await write('mona', p, 'critique');
      await call('mod', 'put', p, `/${note.id}/pin`).expect(204);
      await call('mona', 'patch', p, `/${note.id}`)
        .send({ body: 'critique, typo fixed' })
        .expect(200);
      const { pinned } = await list('mira', p);
      expect(pinned).toMatchObject({
        id: note.id,
        body: 'critique, typo fixed',
      });
      expect(pinned?.editedAt).not.toBeNull();
    });

    it('is unpinned when it is deleted', async () => {
      const p = await paper();
      const note = await write('mona', p, 'critique');
      await write('mira', p, 'answer', { parentId: note.id });
      await call('mod', 'put', p, `/${note.id}/pin`).expect(204);
      await call('mona', 'delete', p, `/${note.id}`).expect(204);
      const now = await list('mira', p);
      expect(now.pinned).toBeNull();
      expect(now.notes).toMatchObject([{ isDeleted: true }]);
    });

    it('stays one when two moderators pin at once, and the database refuses a second or a private pin', async () => {
      const p = await paper();
      const a = await write('mona', p, 'a');
      const b = await write('mona', p, 'b');
      const c = await write('mona', p, 'c', { visibility: 'PRIVATE' });
      const results = await Promise.all([
        call('mod', 'put', p, `/${a.id}/pin`),
        call('admin', 'put', p, `/${b.id}/pin`),
      ]);
      expect(results.every((r) => [204, 409].includes(r.status))).toBe(true);
      expect(
        await prisma.paperNote.count({
          where: { workspacePaperId: p, pinnedAt: { not: null } },
        }),
      ).toBe(1);
      const pin = (id: string) =>
        prisma.paperNote.update({
          where: { id },
          data: { pinnedAt: new Date() },
        });
      const loose = (await row(a.id)).pinnedAt ? b.id : a.id;
      await expect(pin(loose)).rejects.toThrow();
      await expect(pin(c.id)).rejects.toThrow(/paper_note_pinned_check/);
    });
  });
});
