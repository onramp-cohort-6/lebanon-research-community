import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { AuthService } from '../auth/auth.service';
import { FilesService } from '../files/files.service';
import { PrismaService } from '../database/prisma.service';

// The first argument of a mock's first call, for partial matching
const firstArg = (fn: jest.Mock): unknown =>
  (fn.mock.calls as unknown[][])[0]?.[0];

describe('UsersService', () => {
  let service: UsersService;
  const tx = {
    user: { update: jest.fn() },
    researcherProfile: { upsert: jest.fn() },
    affiliation: {
      updateMany: jest.fn(),
      upsert: jest.fn(),
      deleteMany: jest.fn(),
    },
    workspace: { create: jest.fn() },
    researcherInterest: { deleteMany: jest.fn(), createMany: jest.fn() },
  };
  const prisma = {
    organization: { findUnique: jest.fn() },
    affiliation: { findFirst: jest.fn() },
    user: { findUniqueOrThrow: jest.fn(), update: jest.fn() },
    subtopic: { findMany: jest.fn() },
    forUser: jest.fn((_: string, fn: (t: typeof tx) => Promise<void>) =>
      fn(tx),
    ),
  };
  const authService = { me: jest.fn() };
  const filesService = { requireReady: jest.fn(), remove: jest.fn() };
  const body = { name: 'Layla Haddad', isAbroad: false };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.user.findUniqueOrThrow.mockResolvedValue({ onboardedAt: null });
    authService.me.mockResolvedValue({ id: 'user-1' });
    prisma.affiliation.findFirst.mockResolvedValue(null);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuthService, useValue: authService },
        { provide: FilesService, useValue: filesService },
      ],
    }).compile();
    service = module.get(UsersService);
  });

  it('marks the account onboarded the first time', async () => {
    await service.updateMe('user-1', body);

    expect(firstArg(tx.user.update)).toMatchObject({
      where: { id: 'user-1' },
      data: { name: 'Layla Haddad' },
    });
    expect(
      (firstArg(tx.user.update) as { data: { onboardedAt: unknown } }).data
        .onboardedAt,
    ).toBeInstanceOf(Date);
    expect(tx.affiliation.upsert).not.toHaveBeenCalled();
  });

  it('keeps the original onboarding date on later edits', async () => {
    const first = new Date('2026-11-01');
    prisma.user.findUniqueOrThrow.mockResolvedValue({ onboardedAt: first });

    await service.updateMe('user-1', body);

    expect(firstArg(tx.user.update)).toMatchObject({
      data: { onboardedAt: first },
    });
  });

  it('creates no workspace on the first save (task-63: reading lists, not a personal workspace)', async () => {
    await service.updateMe('user-1', body);

    expect(tx.workspace.create).not.toHaveBeenCalled();
    expect(tx.user.update).toHaveBeenCalledTimes(1);
  });

  it('makes a chosen active institution the primary affiliation', async () => {
    prisma.organization.findUnique.mockResolvedValue({ status: 'ACTIVE' });

    await service.updateMe('user-1', {
      ...body,
      organizationId: 'org-1',
      title: 'Associate Professor',
    });

    expect(tx.affiliation.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', isPrimary: true },
      data: { isPrimary: false },
    });
    expect(firstArg(tx.affiliation.upsert)).toMatchObject({
      create: { organizationId: 'org-1', isPrimary: true },
    });
  });

  it('removes only the primary affiliation when the institution is null', async () => {
    await service.updateMe('user-1', { ...body, organizationId: null });

    expect(tx.affiliation.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', isPrimary: true },
    });
    expect(tx.affiliation.updateMany).not.toHaveBeenCalled();
    expect(tx.affiliation.upsert).not.toHaveBeenCalled();
    expect(tx.user.update.mock.invocationCallOrder[0]).toBeLessThan(
      tx.affiliation.deleteMany.mock.invocationCallOrder[0]!,
    );
  });

  it('touches no affiliation when the institution is left out', async () => {
    await service.updateMe('user-1', body);

    expect(tx.affiliation.deleteMany).not.toHaveBeenCalled();
    expect(tx.affiliation.updateMany).not.toHaveBeenCalled();
    expect(tx.affiliation.upsert).not.toHaveBeenCalled();
  });

  describe('a primary institution that is no longer active', () => {
    const edit = { ...body, organizationId: 'org-1', title: 'Professor' };

    beforeEach(() => {
      prisma.organization.findUnique.mockResolvedValue({ status: 'SUSPENDED' });
      prisma.affiliation.findFirst.mockResolvedValue({ userId: 'user-1' });
    });

    it('is accepted, changing only the title', async () => {
      tx.affiliation.updateMany.mockResolvedValue({ count: 1 });

      await service.updateMe('user-1', edit);

      expect(prisma.affiliation.findFirst).toHaveBeenCalledWith({
        where: { userId: 'user-1', organizationId: 'org-1', isPrimary: true },
        select: { userId: true },
      });
      expect(tx.affiliation.updateMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', organizationId: 'org-1', isPrimary: true },
        data: { title: 'Professor' },
      });
      expect(tx.affiliation.upsert).not.toHaveBeenCalled();
    });

    it('is refused when the primary changed during the save', async () => {
      tx.affiliation.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.updateMe('user-1', edit)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(tx.affiliation.upsert).not.toHaveBeenCalled();
    });
  });

  it.each([null, { status: 'PENDING' }, { status: 'SUSPENDED' }])(
    'refuses an institution that is not active (%j)',
    async (organization) => {
      prisma.organization.findUnique.mockResolvedValue(organization);

      await expect(
        service.updateMe('user-1', { ...body, organizationId: 'org-1' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.forUser).not.toHaveBeenCalled();
    },
  );

  describe('interests', () => {
    beforeEach(() => {
      prisma.subtopic.findMany.mockResolvedValue([
        { id: 'id-nlp', slug: 'nlp-x' },
        { id: 'id-bio', slug: 'bio-x' },
      ]);
    });

    it('replaces the whole set, each subtopic once, after locking the user row', async () => {
      await service.updateMe('user-1', {
        ...body,
        interests: ['nlp-x', 'bio-x', 'nlp-x'],
      });

      expect(tx.researcherInterest.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
      });
      expect(tx.researcherInterest.createMany).toHaveBeenCalledWith({
        data: [
          { userId: 'user-1', subtopicId: 'id-nlp' },
          { userId: 'user-1', subtopicId: 'id-bio' },
        ],
      });
      expect(tx.user.update.mock.invocationCallOrder[0]).toBeLessThan(
        tx.researcherInterest.deleteMany.mock.invocationCallOrder[0]!,
      );
    });

    it('clears them when the list is empty', async () => {
      await service.updateMe('user-1', { ...body, interests: [] });

      expect(tx.researcherInterest.deleteMany).toHaveBeenCalled();
      expect(tx.researcherInterest.createMany).toHaveBeenCalledWith({
        data: [],
      });
    });

    it('keeps them when the body has none', async () => {
      await service.updateMe('user-1', body);

      expect(tx.researcherInterest.deleteMany).not.toHaveBeenCalled();
    });

    it('refuses a slug that is not on the list, writing nothing', async () => {
      await expect(
        service.updateMe('user-1', { ...body, interests: ['nope'] }),
      ).rejects.toThrow('Unknown field: nope.');
      expect(prisma.forUser).not.toHaveBeenCalled();
    });
  });

  describe('avatar', () => {
    const old = { id: 'old-file', objectKey: 'avatars/old.jpg' };

    it('sets a new avatar and deletes the previous one', async () => {
      prisma.user.findUniqueOrThrow.mockResolvedValue({ avatarFile: old });
      filesService.remove.mockResolvedValue(undefined);

      await service.setAvatar('user-1', 'new-file');

      expect(filesService.requireReady).toHaveBeenCalledWith(
        'user-1',
        'new-file',
        'AVATAR',
      );
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { avatarFileId: 'new-file' },
      });
      expect(filesService.remove).toHaveBeenCalledWith(old);
    });

    it('still succeeds when deleting the old file fails', async () => {
      prisma.user.findUniqueOrThrow.mockResolvedValue({ avatarFile: old });
      filesService.remove.mockRejectedValue(new Error('storage down'));

      await expect(service.removeAvatar('user-1')).resolves.toEqual({
        id: 'user-1',
      });
    });

    it('does not touch the user when the file is not a ready avatar', async () => {
      filesService.requireReady.mockRejectedValue(new Error('not ready'));

      await expect(service.setAvatar('user-1', 'pdf-file')).rejects.toThrow();
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
  });
});
