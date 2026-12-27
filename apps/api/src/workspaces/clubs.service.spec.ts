import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  clubCreateRequestSchema,
  clubUpdateRequestSchema,
} from '@repo/contracts';
import type { PrismaService } from '../database/prisma.service';
import type { ResearchersService } from '../researchers/researchers.service';
import { ClubsService } from './clubs.service';
import type { JoinRequestsService } from './join-requests.service';

// Topic tags on create and update (task-25); the rest of the service is
// covered by test/clubs.e2e-spec.ts and test/club-settings.e2e-spec.ts
describe('ClubsService topic tags', () => {
  const tx = {
    $queryRaw: jest.fn(),
    workspace: { updateMany: jest.fn(), findFirst: jest.fn() },
    workspaceSubtopic: { deleteMany: jest.fn(), createMany: jest.fn() },
  };
  const prisma = {
    subtopic: { findMany: jest.fn() },
    forNewWorkspace: jest.fn(),
    forWorkspace: jest.fn(
      (_w: string, _u: string, fn: (t: typeof tx) => Promise<unknown>) =>
        fn(tx),
    ),
  };
  const service = new ClubsService(
    prisma as unknown as PrismaService,
    { isVisible: () => true } as unknown as ResearchersService,
    {} as JoinRequestsService,
    null, // no Meilisearch
  );
  const scope = { workspaceId: 'w1', userId: 'u1', role: 'ADMIN' as const };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(service, 'detail').mockResolvedValue({} as never);
    prisma.subtopic.findMany.mockResolvedValue([{ id: 'id-a', slug: 'a' }]);
    prisma.forNewWorkspace.mockResolvedValue({ id: 'w1', slug: 'club' });
    tx.$queryRaw.mockResolvedValue([{}]);
    tx.workspace.findFirst.mockResolvedValue({ slug: 'club' });
  });

  it('caps a club at 5 tags, on create and on update', () => {
    const six = ['a', 'b', 'c', 'd', 'e', 'f'];
    expect(
      clubCreateRequestSchema.safeParse({ name: 'x', subtopics: six }).success,
    ).toBe(false);
    expect(clubUpdateRequestSchema.safeParse({ subtopics: six }).success).toBe(
      false,
    );
  });

  it('creates the club with its tags, which are not a workspace column', async () => {
    await service.create(
      'u1',
      clubCreateRequestSchema.parse({ name: 'Club', subtopics: ['a'] }),
    );

    const [, data, tags] = prisma.forNewWorkspace.mock.calls[0] as [
      string,
      object,
      string[],
    ];
    expect(data).not.toHaveProperty('subtopics');
    expect(tags).toEqual(['id-a']);
  });

  it('replaces the set, leaving the other settings alone', async () => {
    await service.update(scope, { subtopics: ['a'] });

    expect(tx.workspace.updateMany).not.toHaveBeenCalled();
    expect(tx.workspaceSubtopic.deleteMany).toHaveBeenCalled();
    expect(tx.workspaceSubtopic.createMany).toHaveBeenCalledWith({
      data: [{ workspaceId: 'w1', subtopicId: 'id-a' }],
    });
  });

  it('keeps the tags when only another setting changes', async () => {
    await service.update(scope, { name: 'New' });

    expect(tx.workspace.updateMany).toHaveBeenCalledWith({
      data: { name: 'New' },
    });
    expect(tx.workspaceSubtopic.deleteMany).not.toHaveBeenCalled();
  });

  it('refuses a slug that is not on the list before writing', async () => {
    await expect(
      service.update(scope, { subtopics: ['nope'] }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.forWorkspace).not.toHaveBeenCalled();
  });

  it('answers 404 for a club deleted meanwhile', async () => {
    tx.$queryRaw.mockResolvedValue([]);
    await expect(
      service.update(scope, { subtopics: ['a'] }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.workspaceSubtopic.createMany).not.toHaveBeenCalled();
  });
});
