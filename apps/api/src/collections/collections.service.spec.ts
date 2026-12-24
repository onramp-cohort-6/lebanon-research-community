import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../database/prisma.service';
import { CollectionsService } from './collections.service';

// The rules of the service with a fake transaction. The SQL itself, the
// locks and row-level security are proved in test/collections.e2e-spec.ts.
describe('CollectionsService', () => {
  const tx = {
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn(),
    paper: { findFirst: jest.fn() },
    collection: { findMany: jest.fn(), updateMany: jest.fn() },
    collectionPaper: { findMany: jest.fn(), deleteMany: jest.fn() },
  };
  const service = new CollectionsService({
    forUser: (_userId: string, work: (t: typeof tx) => unknown) => work(tx),
  } as unknown as PrismaService);
  /** The SQL text of each raw statement run. */
  const statements = () =>
    (tx.$executeRaw.mock.calls as [TemplateStringsArray][]).map(([sql]) =>
      sql.join('?'),
    );

  beforeEach(() => jest.resetAllMocks());

  it('makes the default list before reading the lists', async () => {
    tx.collection.findMany.mockResolvedValue([]);

    await service.list('u1');

    expect(statements()[0]).toContain(
      'ON CONFLICT (user_id) WHERE is_default DO NOTHING',
    );
    expect(tx.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.collection.findMany.mock.invocationCallOrder[0]!,
    );
  });

  describe('reorder', () => {
    beforeEach(() => {
      tx.$queryRaw.mockResolvedValue([{ id: 'c1' }]);
      tx.collectionPaper.findMany.mockResolvedValue([
        { paperId: 'p1' },
        { paperId: 'p2' },
      ]);
    });

    it.each([
      ['a missing paper', ['p1']],
      ['a paper twice', ['p1', 'p1']],
      ['an unknown paper', ['p1', 'p3']],
      ['an extra paper', ['p1', 'p2', 'p3']],
    ])('refuses %s', async (_name, paperIds) => {
      await expect(service.reorder('u1', 'c1', paperIds)).rejects.toThrow(
        BadRequestException,
      );
      expect(tx.$executeRaw).not.toHaveBeenCalled();
    });

    it('answers 404 for a list that is not the caller’s', async () => {
      tx.$queryRaw.mockResolvedValue([]);

      await expect(service.reorder('u1', 'c1', [])).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('removePaper', () => {
    it('touches the list, which locks it, then removes the paper', async () => {
      tx.collectionPaper.deleteMany.mockResolvedValue({ count: 1 });

      await service.removePaper('u1', 'c1', 'p1');

      expect(tx.collectionPaper.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'u1', collectionId: 'c1', paperId: 'p1' },
      });
      expect(tx.collection.updateMany.mock.calls[0]).toMatchObject([
        { where: { id: 'c1', userId: 'u1' } },
      ]);
      expect(tx.collection.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
        tx.collectionPaper.deleteMany.mock.invocationCallOrder[0]!,
      );
    });

    it('answers 404 when nothing was removed', async () => {
      tx.collectionPaper.deleteMany.mockResolvedValue({ count: 0 });

      await expect(service.removePaper('u1', 'c1', 'p1')).rejects.toThrow(
        'This paper is not in this reading list.',
      );
    });
  });

  describe('save', () => {
    beforeEach(() => {
      tx.paper.findFirst.mockResolvedValue({ id: 'p1' });
      tx.$queryRaw.mockResolvedValue([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
      tx.collectionPaper.findMany.mockResolvedValue([
        { collectionId: 'a' },
        { collectionId: 'b' },
      ]);
    });

    it('adds and removes only the difference, and touches those lists', async () => {
      await expect(service.save('u1', 'p1', ['b', 'c', 'c'])).resolves.toEqual({
        collectionIds: ['b', 'c'],
      });

      expect(tx.collectionPaper.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'u1', paperId: 'p1', collectionId: { in: ['a'] } },
      });
      // The default list, then the one insert
      expect(statements()).toHaveLength(2);
      expect(tx.collection.updateMany.mock.calls[0]).toMatchObject([
        { where: { userId: 'u1', id: { in: ['c', 'a'] } } },
      ]);
    });

    it('writes nothing when the lists already match', async () => {
      await service.save('u1', 'p1', ['a', 'b']);

      expect(tx.collectionPaper.deleteMany).not.toHaveBeenCalled();
      expect(tx.collection.updateMany).not.toHaveBeenCalled();
      expect(statements()).toHaveLength(1); // the default list only
    });

    it('refuses a list that is not the caller’s', async () => {
      await expect(service.save('u1', 'p1', ['a', 'x'])).rejects.toThrow(
        'Reading list not found.',
      );
      expect(tx.collectionPaper.deleteMany).not.toHaveBeenCalled();
    });

    it('refuses an unknown paper', async () => {
      tx.paper.findFirst.mockResolvedValue(null);

      await expect(service.save('u1', 'p9', [])).rejects.toThrow(
        'Paper not found.',
      );
    });
  });
});
