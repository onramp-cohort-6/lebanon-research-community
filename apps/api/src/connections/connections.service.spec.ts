import { Test } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { ResearchersService } from '../researchers/researchers.service';
import { ConnectionsService } from './connections.service';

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

  beforeEach(async () => {
    findUnique = jest.fn().mockResolvedValue(null);
    create = jest.fn().mockResolvedValue({});
    updateMany = jest.fn().mockResolvedValue({ count: 1 });
    assertVisible = jest.fn().mockResolvedValue(undefined);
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
              deleteMany: jest.fn(),
            },
          },
        },
        {
          provide: ResearchersService,
          useValue: {
            assertVisible,
            statusBetween: jest.fn().mockResolvedValue('PENDING_SENT'),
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
    await expect(service.accept(me, them)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(findUnique).toHaveBeenCalledTimes(3);
  });

  it('answers 404 when there is no request to accept', async () => {
    await expect(service.accept(me, them)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(updateMany).not.toHaveBeenCalled();
  });
});
