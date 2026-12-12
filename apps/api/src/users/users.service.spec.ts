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
    affiliation: { updateMany: jest.fn(), upsert: jest.fn() },
    workspace: { create: jest.fn() },
  };
  const prisma = {
    organization: { findUnique: jest.fn() },
    user: { findUniqueOrThrow: jest.fn(), update: jest.fn() },
    $transaction: jest.fn((fn: (t: typeof tx) => Promise<void>) => fn(tx)),
  };
  const authService = { me: jest.fn() };
  const filesService = { requireReady: jest.fn(), remove: jest.fn() };
  const body = { name: 'Layla Haddad', isAbroad: false };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.user.findUniqueOrThrow.mockResolvedValue({ onboardedAt: null });
    authService.me.mockResolvedValue({ id: 'user-1' });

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

  it('creates the personal workspace, with the user as ADMIN, on the first save', async () => {
    await service.updateMe('user-1', body);

    expect(tx.workspace.create).toHaveBeenCalledTimes(1);
    expect(firstArg(tx.workspace.create)).toEqual({
      data: {
        slug: 'personal-user-1',
        name: 'Personal library',
        kind: 'PERSONAL',
        joinPolicy: 'INVITE_ONLY',
        founderId: 'user-1',
        personalUserId: 'user-1',
        memberships: { create: { userId: 'user-1', role: 'ADMIN' } },
      },
    });
  });

  it('does not create a second personal workspace on later edits', async () => {
    prisma.user.findUniqueOrThrow.mockResolvedValue({
      onboardedAt: new Date('2026-11-01'),
    });

    await service.updateMe('user-1', body);

    expect(tx.workspace.create).not.toHaveBeenCalled();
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

  it.each([null, { status: 'PENDING' }, { status: 'SUSPENDED' }])(
    'refuses an institution that is not active (%j)',
    async (organization) => {
      prisma.organization.findUnique.mockResolvedValue(organization);

      await expect(
        service.updateMe('user-1', { ...body, organizationId: 'org-1' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    },
  );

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
