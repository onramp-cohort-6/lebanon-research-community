import { Test } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { ResearchersService } from '../researchers/researchers.service';
import {
  ConnectionsService,
  decodeCursor,
  encodeCursor,
} from './connections.service';

const me = '00000000-0000-7000-8000-00000000000a';
const them = '00000000-0000-7000-8000-00000000000b';
const pendingFromThem = {
  id: 'pair-1',
  requesterId: them,
  status: 'PENDING',
  respondedAt: null,
  withdrawnAt: null,
};

describe('ConnectionsService', () => {
  let service: ConnectionsService;
  let findUnique: jest.Mock;
  let create: jest.Mock;
  let updateMany: jest.Mock;
  let assertVisible: jest.Mock;
  let isVisible: jest.Mock;
  let deleteMany: jest.Mock;

  beforeEach(async () => {
    findUnique = jest.fn().mockResolvedValue(null);
    create = jest.fn().mockResolvedValue({});
    updateMany = jest.fn().mockResolvedValue({ count: 1 });
    assertVisible = jest.fn().mockResolvedValue(undefined);
    isVisible = jest.fn().mockResolvedValue(true);
    deleteMany = jest.fn().mockResolvedValue({ count: 1 });
    const moduleRef = await Test.createTestingModule({
      providers: [
        ConnectionsService,
        {
          provide: PrismaService,
          useValue: {
            connection: {
              findUnique,
              create,
              updateMany,
              deleteMany,
            },
            // The transaction client is the same mock
            $transaction: (fn: (tx: unknown) => unknown) =>
              fn({ connection: { create, deleteMany } }),
          },
        },
        {
          provide: ResearchersService,
          useValue: {
            assertVisible,
            isVisible,
            connectionBetween: jest.fn().mockResolvedValue({
              connectionStatus: 'PENDING_SENT',
              connectionRequestId: null,
            }),
            connectionCounts: jest.fn().mockResolvedValue(new Map()),
          },
        },
      ],
    }).compile();
    service = moduleRef.get(ConnectionsService);
  });

  it('refuses connecting to yourself before reading anything', async () => {
    await expect(service.send(me, me)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('answers 404 for someone who is not a visible researcher', async () => {
    assertVisible.mockRejectedValueOnce(new NotFoundException());
    await expect(service.send(me, them)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(create).not.toHaveBeenCalled();
  });

  it('stores the pair sorted, with me as the requester', async () => {
    await service.send(them, me);
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userLowId: me,
        userHighId: them,
        requesterId: them,
      }) as unknown,
    });
  });

  it('turns a same-moment request into accepting theirs', async () => {
    // Both read "no row"; their insert won, ours hits the unique pair
    findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(pendingFromThem);
    create.mockRejectedValueOnce(
      Object.assign(new Error('dup'), { code: 'P2002' }),
    );

    await service.send(me, them);

    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'pair-1', status: 'PENDING', requesterId: them },
      data: expect.objectContaining({ status: 'ACCEPTED' }) as unknown,
    });
  });

  it('gives up with 409 when the pair keeps changing under it', async () => {
    findUnique.mockResolvedValue(pendingFromThem);
    updateMany.mockResolvedValue({ count: 0 });
    await expect(service.accept(me, them, 'pair-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(findUnique).toHaveBeenCalledTimes(3);
  });

  it('answers 404 when there is no request to accept', async () => {
    await expect(service.accept(me, them, 'pair-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('refuses a request from an account that has not finished onboarding', async () => {
    isVisible.mockResolvedValueOnce(false);
    await expect(service.send(me, them)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(create).not.toHaveBeenCalled();
  });

  it('does not answer a newer request than the one shown', async () => {
    // They withdrew the request I was looking at and sent a new one
    findUnique.mockResolvedValue({ ...pendingFromThem, id: 'pair-2' });
    await expect(service.accept(me, them, 'pair-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('gives a held request a new row: new id and sent time, still declined', async () => {
    const declinedAt = new Date(Date.now() - 86_400_000);
    findUnique.mockResolvedValue({
      id: 'pair-1',
      userLowId: me,
      userHighId: them,
      requesterId: me,
      status: 'DECLINED',
      respondedAt: declinedAt,
      withdrawnAt: new Date(),
    });
    await service.send(me, them);
    expect(deleteMany).toHaveBeenCalledWith({
      where: expect.objectContaining({ id: 'pair-1' }) as unknown,
    });
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userLowId: me,
        userHighId: them,
        requesterId: me,
        status: 'DECLINED',
        respondedAt: declinedAt,
        requestedAt: expect.any(Date) as unknown,
      }) as unknown,
    });
    const [[arg]] = create.mock.calls as [[{ data: object }]];
    expect(arg.data).not.toHaveProperty('id');
  });

  it('answers 404 when the connection was ended first, without reading again', async () => {
    findUnique.mockResolvedValue({
      ...pendingFromThem,
      status: 'ACCEPTED',
      userLowId: me,
      userHighId: them,
    });
    deleteMany.mockResolvedValue({ count: 0 });

    await expect(service.remove(me, them, 'CONNECTION')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(findUnique).toHaveBeenCalledTimes(1);
    expect(deleteMany).toHaveBeenCalledWith({
      where: { id: 'pair-1', status: 'ACCEPTED' },
    });
  });
});

describe('connection cursors', () => {
  it('round-trips the time and id of a page end', () => {
    const c = { at: new Date('2026-12-18T09:00:00.123Z'), id: them };
    expect(decodeCursor(encodeCursor(c))).toEqual(c);
  });

  it('rejects a cursor it did not make', () => {
    expect(() => decodeCursor('bm9wZQ')).toThrow(BadRequestException);
  });
});
