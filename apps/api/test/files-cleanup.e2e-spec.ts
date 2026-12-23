import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { App } from 'supertest/types';
import type { PrismaClient } from '@repo/db';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { FilesService } from '../src/files/files.service';
import { StorageService } from '../src/storage/storage.service';
import { ownerPrisma } from './owner-prisma';

// The hourly cleanup against real Postgres: app.abandoned_files() picks the
// files and row-level security lets cedar_app delete them (task-75). Storage
// is stubbed, and deletes only this run's objects, so files other suites or a
// developer left in the database keep their rows.
describe('File cleanup (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient;
  const run = randomUUID().slice(0, 8);
  const prefix = `paper-pdfs/cleanup-${run}-`;
  const storage = {
    delete: jest.fn((key: string) =>
      key.startsWith(prefix)
        ? Promise.resolve()
        : Promise.reject(new Error('not an object of this test')),
    ),
  };
  let userId: string;
  let workspaceId: string;

  const hoursAgo = (hours: number) =>
    new Date(Date.now() - hours * 60 * 60 * 1000);
  const pdf = async (name: string, uploadedAt: Date) =>
    (
      await prisma.storedFile.create({
        data: {
          ownerId: userId,
          workspaceId,
          purpose: 'PAPER_PDF',
          status: 'READY',
          objectKey: `${prefix}${name}.pdf`,
          contentType: 'application/pdf',
          sizeBytes: 1000,
          originalName: `${name}.pdf`,
          createdAt: uploadedAt,
          uploadedAt,
        },
      })
    ).id;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(StorageService)
      .useValue(storage)
      .compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();

    // The uploader is not a member of the club: someone who has left still
    // has their orphan removed
    userId = (
      await prisma.user.create({
        data: { email: `cleanup-${run}@files-test.example`, name: 'cleanup' },
      })
    ).id;
    workspaceId = (
      await prisma.workspace.create({
        data: {
          slug: `cleanup-${run}`,
          name: 'Cleanup club',
          kind: 'CLUB',
          joinPolicy: 'APPROVAL_REQUIRED',
        },
      })
    ).id;
  });

  afterAll(async () => {
    // Only this suite's rows: a filter on an id never set would match them all
    try {
      if (workspaceId) {
        await prisma.workspace.deleteMany({ where: { id: workspaceId } });
      }
      if (userId) await prisma.user.deleteMany({ where: { id: userId } });
    } finally {
      await prisma?.$disconnect();
      await app?.close();
    }
  });

  const claim = async (fileId: string) =>
    (
      await prisma.$queryRaw<{ claimed: boolean }[]>`
        SELECT app.claim_abandoned_file(${fileId}::uuid, ${hoursAgo(24)}::timestamptz) AS claimed`
    )[0]!.claimed;

  it('removes an old PDF no paper points at, not an attached or new one', async () => {
    const attached = await pdf('attached', hoursAgo(25));
    await prisma.workspacePaper.create({
      data: { workspaceId, pdfFileId: attached },
    });
    const orphan = await pdf('orphan', hoursAgo(25));
    const recent = await pdf('recent', hoursAgo(1));

    // A large batch, so other leftovers cannot crowd these files out
    await app.get(FilesService).cleanupAbandoned(10_000);

    const left = await prisma.storedFile.findMany({
      where: { id: { in: [attached, orphan, recent] } },
      select: { id: true },
    });
    expect(left.map((f) => f.id).sort()).toEqual([attached, recent].sort());
    expect(storage.delete).toHaveBeenCalledWith(`${prefix}orphan.pdf`);
    expect(storage.delete).not.toHaveBeenCalledWith(`${prefix}attached.pdf`);
    expect(storage.delete).not.toHaveBeenCalledWith(`${prefix}recent.pdf`);
  });

  it('a claim waits for a paper being added with the PDF, then keeps it', async () => {
    const racing = await pdf('racing', hoursAgo(25));
    let claimed: Promise<boolean> | undefined;
    // The add as PapersService does it: the file read FOR SHARE, then the paper
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM stored_file WHERE id = ${racing}::uuid AND status = 'READY' FOR SHARE`;
      await tx.workspacePaper.create({
        data: { workspaceId, pdfFileId: racing },
      });
      claimed = claim(racing); // another connection, blocked by the lock
      await new Promise((resolve) => setTimeout(resolve, 300));
    });
    expect(await claimed).toBe(false);
    const file = await prisma.storedFile.findUniqueOrThrow({
      where: { id: racing },
    });
    expect(file.status).toBe('READY');
  });

  it('a PDF claimed for deletion can no longer be added to a library', async () => {
    const claimedPdf = await pdf('claimed', hoursAgo(25));
    expect(await claim(claimedPdf)).toBe(true);
    // An attach after the claim reads it under the same lock: no longer READY
    const ready = await prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM stored_file WHERE id = ${claimedPdf}::uuid AND status = 'READY' FOR SHARE`;
    expect(ready).toEqual([]);
    // Still an old unfinished upload, so a failed object delete is retried
    await app.get(FilesService).cleanupAbandoned(10_000);
    expect(await prisma.storedFile.count({ where: { id: claimedPdf } })).toBe(
      0,
    );
    expect(storage.delete).toHaveBeenCalledWith(`${prefix}claimed.pdf`);
  });
});
