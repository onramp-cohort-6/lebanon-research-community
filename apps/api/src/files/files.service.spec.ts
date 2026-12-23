import { BadRequestException, Logger, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { FilesService } from './files.service';
import { PrismaService } from '../database/prisma.service';
import { StorageService } from '../storage/storage.service';
import { RateLimitService } from '../auth/rate-limit.service';

const PDF_HEAD = Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]);
const PNG_HEAD = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

const firstArg = (fn: jest.Mock): unknown =>
  (fn.mock.calls as unknown[][])[0]?.[0];

describe('FilesService', () => {
  let service: FilesService;
  const prisma = {
    storedFile: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn(),
    },
    // Row-level security wrappers (task-26): run the work on this same mock
    forUser: jest.fn(),
    forWorkspace: jest.fn(),
    $queryRaw: jest.fn(),
  };
  const storage = {
    presignUpload: jest.fn(),
    presignDownload: jest.fn(),
    sizeOf: jest.fn(),
    readHead: jest.fn(),
    delete: jest.fn(),
  };
  const rateLimit = { consume: jest.fn() };

  const pending = {
    id: 'file-1',
    ownerId: 'user-1',
    purpose: 'PAPER_PDF',
    status: 'PENDING',
    objectKey: 'paper-pdfs/abc.pdf',
    contentType: 'application/pdf',
    sizeBytes: 1000,
    originalName: 'paper.pdf',
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    prisma.forUser.mockImplementation(
      (_userId: string, work: (tx: typeof prisma) => unknown) => work(prisma),
    );
    prisma.forWorkspace.mockImplementation(
      (_w: string, _u: string, work: (tx: typeof prisma) => unknown) =>
        work(prisma),
    );
    storage.presignUpload.mockResolvedValue({
      url: 'http://s3/upload',
      headers: { 'Content-Type': 'application/pdf' },
    });
    const module = await Test.createTestingModule({
      providers: [
        FilesService,
        { provide: PrismaService, useValue: prisma },
        { provide: StorageService, useValue: storage },
        { provide: RateLimitService, useValue: rateLimit },
      ],
    }).compile();
    service = module.get(FilesService);
  });

  describe('createUpload', () => {
    const body = {
      purpose: 'PAPER_PDF' as const,
      contentType: 'application/pdf',
      sizeBytes: 1000,
      fileName: '../../etc/My paper.pdf',
    };

    it('records a pending file under the purpose prefix and signs an upload', async () => {
      prisma.storedFile.create.mockResolvedValue({ id: 'file-1' });

      const res = await service.createUpload('user-1', body);

      expect(firstArg(prisma.storedFile.create)).toMatchObject({
        data: { ownerId: 'user-1', originalName: 'My paper.pdf' },
      });
      const { data } = firstArg(prisma.storedFile.create) as {
        data: { objectKey: string };
      };
      expect(data.objectKey).toMatch(/^paper-pdfs\/[0-9a-f-]{36}\.pdf$/);
      expect(res).toMatchObject({
        fileId: 'file-1',
        uploadUrl: 'http://s3/upload',
      });
      expect(rateLimit.consume).toHaveBeenCalledWith(
        'uploads:user:user-1',
        30,
        3600,
        expect.any(String),
      );
    });

    it.each([
      ['a type the purpose does not accept', { purpose: 'AVATAR' as const }],
      [
        'an SVG avatar',
        { purpose: 'AVATAR' as const, contentType: 'image/svg+xml' },
      ],
      ['a file over the limit', { sizeBytes: 51 * 1024 * 1024 }],
    ])('refuses %s', async (_label, change) => {
      await expect(
        service.createUpload('user-1', { ...body, ...change }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.storedFile.create).not.toHaveBeenCalled();
    });
  });

  describe('complete', () => {
    it('marks a file READY when size and first bytes match', async () => {
      prisma.storedFile.findFirst.mockResolvedValue(pending);
      storage.sizeOf.mockResolvedValue(1000);
      storage.readHead.mockResolvedValue(PDF_HEAD);
      prisma.storedFile.update.mockResolvedValue({
        ...pending,
        status: 'READY',
      });

      await expect(service.complete('user-1', 'file-1')).resolves.toMatchObject(
        {
          id: 'file-1',
          url: '/files/file-1/content',
        },
      );
      expect(firstArg(prisma.storedFile.update)).toMatchObject({
        data: { status: 'READY' },
      });
    });

    it('returns a READY file again without checking storage', async () => {
      prisma.storedFile.findFirst.mockResolvedValue({
        ...pending,
        status: 'READY',
      });

      await service.complete('user-1', 'file-1');
      expect(storage.sizeOf).not.toHaveBeenCalled();
    });

    it('asks to upload first when nothing is in the bucket', async () => {
      prisma.storedFile.findFirst.mockResolvedValue(pending);
      storage.sizeOf.mockResolvedValue(null);

      await expect(service.complete('user-1', 'file-1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(storage.delete).not.toHaveBeenCalled();
    });

    it.each([
      ['a different size', 999, PDF_HEAD],
      ['content that is not a PDF', 1000, PNG_HEAD],
    ])('deletes a file with %s', async (_label, size, head) => {
      prisma.storedFile.findFirst.mockResolvedValue(pending);
      storage.sizeOf.mockResolvedValue(size);
      storage.readHead.mockResolvedValue(head);

      await expect(service.complete('user-1', 'file-1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(storage.delete).toHaveBeenCalledWith(pending.objectKey);
      expect(prisma.storedFile.deleteMany).toHaveBeenCalledWith({
        where: { id: 'file-1' },
      });
    });

    it("cannot complete someone else's file", async () => {
      prisma.storedFile.findFirst.mockResolvedValue(null);

      await expect(service.complete('user-2', 'file-1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(firstArg(prisma.storedFile.findFirst)).toEqual({
        where: { id: 'file-1', ownerId: 'user-2' },
      });
    });
  });

  describe('downloadUrl', () => {
    const presignedCacheControl = () =>
      (
        storage.presignDownload.mock.calls[0] as [
          string,
          { cacheControl: string },
        ]
      )[1].cacheControl;
    const ready = { ...pending, status: 'READY' };

    it('lets anyone signed in see an avatar', async () => {
      prisma.storedFile.findFirst.mockResolvedValue({
        ...ready,
        purpose: 'AVATAR',
      });
      storage.presignDownload.mockResolvedValue('http://s3/signed');

      await expect(
        service.downloadUrl('someone-else', 'file-1'),
      ).resolves.toMatchObject({ url: 'http://s3/signed' });
      expect(presignedCacheControl()).toBe('private, max-age=3600');
    });

    it('never lets the browser cache a paper PDF', async () => {
      prisma.storedFile.findFirst.mockResolvedValue(ready);
      storage.presignDownload.mockResolvedValue('http://s3/signed');

      await expect(service.downloadUrl('user-1', 'file-1')).resolves.toEqual({
        url: 'http://s3/signed',
        cacheControl: 'no-store',
      });
      expect(presignedCacheControl()).toBe('no-store');
    });

    it('keeps a paper PDF with its owner', async () => {
      prisma.storedFile.findFirst.mockResolvedValue(ready);
      storage.presignDownload.mockResolvedValue('http://s3/signed');

      await expect(service.downloadUrl('user-1', 'file-1')).resolves.toEqual(
        expect.objectContaining({ url: 'http://s3/signed' }),
      );
      await expect(
        service.downloadUrl('someone-else', 'file-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  it('cleanup removes each abandoned file and keeps going after a failure', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    prisma.$queryRaw
      .mockResolvedValueOnce([
        { id: 'a', objectKey: 'k/a', ownerId: 'owner-a' },
        { id: 'b', objectKey: 'paper-pdfs/b.pdf', ownerId: 'owner-b' },
        { id: 'c', objectKey: 'paper-pdfs/c.pdf', ownerId: 'owner-c' },
      ])
      .mockResolvedValue([{ claimed: true }]);
    storage.delete.mockRejectedValueOnce(new Error('timeout'));

    await expect(service.cleanupAbandoned()).resolves.toBe(2);
    expect(storage.delete.mock.calls).toEqual([
      ['k/a'],
      ['paper-pdfs/b.pdf'],
      ['paper-pdfs/c.pdf'],
    ]);
    // The file whose object could not be deleted keeps its row, to be retried
    expect(prisma.storedFile.deleteMany.mock.calls).toEqual([
      [{ where: { id: 'b' } }],
      [{ where: { id: 'c' } }],
    ]);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('Could not remove file a'),
    );
    // Each row is removed by its owner, the case row-level security allows
    expect(prisma.forUser).toHaveBeenCalledWith(
      'owner-b',
      expect.any(Function),
    );
    warn.mockRestore();
  });

  it('cleanup leaves a file it could not claim (attached since it was listed)', async () => {
    prisma.$queryRaw
      .mockResolvedValueOnce([
        { id: 'a', objectKey: 'paper-pdfs/a.pdf', ownerId: 'owner-a' },
        { id: 'b', objectKey: 'paper-pdfs/b.pdf', ownerId: 'owner-b' },
      ])
      .mockResolvedValueOnce([{ claimed: false }])
      .mockResolvedValueOnce([{ claimed: true }]);

    await expect(service.cleanupAbandoned()).resolves.toBe(1);
    expect(storage.delete.mock.calls).toEqual([['paper-pdfs/b.pdf']]);
    expect(prisma.storedFile.deleteMany.mock.calls).toEqual([
      [{ where: { id: 'b' } }],
    ]);
  });
});
