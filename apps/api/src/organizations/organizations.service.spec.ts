import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { OrganizationsService } from './organizations.service';
import { SEARCH_ENGINE } from '../search/search.constants';
import { PrismaService } from '../database/prisma.service';

// A row as Prisma returns it for the detail select
const row = (status: string) => ({
  id: 'org-1',
  name: 'American University of Beirut',
  shortName: 'AUB',
  kind: 'UNIVERSITY',
  status,
  website: null,
  city: 'Beirut',
  createdAt: new Date(),
  updatedAt: new Date(),
  approvedAt: null,
  description: null,
  requestedBy: null,
  approvedBy: null,
  parent: null,
  children: [],
  units: [],
  admins: [
    { user: { id: 'u-1', email: 'a@aub.example', name: 'A' }, unit: null },
  ],
  _count: { affiliations: 0, admins: 1, units: 2 },
});

describe('OrganizationsService', () => {
  let service: OrganizationsService;
  // The transaction client is the same mock: these tests are about which
  // writes happen, the e2e suite about the queries
  const prisma = {
    organization: {
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      updateMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
    },
    organizationAdmin: { createMany: jest.fn() },
    auditLog: { create: jest.fn() },
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
    forUser: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation(
      (work: (tx: typeof prisma) => unknown) => work(prisma),
    );
    prisma.forUser.mockImplementation(
      (_userId: string, work: (tx: typeof prisma) => unknown) => work(prisma),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrganizationsService,
        { provide: PrismaService, useValue: prisma },
        { provide: SEARCH_ENGINE, useValue: null },
      ],
    }).compile();

    service = module.get<OrganizationsService>(OrganizationsService);
  });

  it('approves a pending organization', async () => {
    prisma.organization.updateMany.mockResolvedValue({ count: 1 });
    prisma.organization.findUnique.mockResolvedValue(row('ACTIVE'));
    prisma.organization.findUniqueOrThrow.mockResolvedValue({
      requestedById: 'u-1',
    });

    await expect(service.approve('org-1', 'admin-1')).resolves.toMatchObject({
      status: 'ACTIVE',
      counts: { affiliations: 0, admins: 1, units: 2 },
      admins: [{ id: 'u-1', unit: null }],
    });
    expect(prisma.organization.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'org-1', status: 'PENDING' } }),
    );
  });

  it('makes the requester the first admin and records the approval', async () => {
    prisma.organization.updateMany.mockResolvedValue({ count: 1 });
    prisma.organization.findUnique.mockResolvedValue(row('ACTIVE'));
    prisma.organization.findUniqueOrThrow.mockResolvedValue({
      requestedById: 'u-1',
    });

    await service.approve('org-1', 'admin-1');

    expect(prisma.organizationAdmin.createMany).toHaveBeenCalledWith({
      data: [{ organizationId: 'org-1', userId: 'u-1', unitId: null }],
      skipDuplicates: true,
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorId: 'admin-1',
        workspaceId: null,
        action: 'INSTITUTION_APPROVED',
        detail: { organizationId: 'org-1', firstAdminId: 'u-1' },
      },
    });
  });

  it('refuses to approve once the requester’s account is gone', async () => {
    prisma.organization.updateMany.mockResolvedValue({ count: 1 });
    prisma.organization.findUnique.mockResolvedValue(row('ACTIVE'));
    prisma.organization.findUniqueOrThrow.mockResolvedValue({
      requestedById: null,
    });

    await expect(service.approve('org-1', 'admin-1')).rejects.toBeInstanceOf(
      ConflictException,
    );

    expect(prisma.organizationAdmin.createMany).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('refuses to act on an organization that is not pending', async () => {
    prisma.organization.updateMany.mockResolvedValue({ count: 0 });
    prisma.organization.findUnique.mockResolvedValue(row('REJECTED'));

    await expect(service.approve('org-1', 'admin-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(service.reject('org-1', 'admin-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    // The loser of two decisions writes nothing
    expect(prisma.organizationAdmin.createMany).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('throws when the organization does not exist', async () => {
    prisma.organization.updateMany.mockResolvedValue({ count: 0 });
    prisma.organization.findUnique.mockResolvedValue(null);

    await expect(service.reject('nope', 'admin-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  describe('request', () => {
    const input = {
      name: 'Cedar Institute',
      shortName: 'CI',
      kind: 'UNIVERSITY' as const,
      city: '',
    };

    it.each([
      ['ACTIVE', 'This institution is already listed.'],
      ['PENDING', 'This institution has already been requested.'],
    ])('refuses a name that is %s', async (status, message) => {
      prisma.$queryRaw.mockResolvedValue([{ status }]);

      await expect(service.request('u-1', input)).rejects.toThrow(
        new ConflictException(message),
      );
      expect(prisma.organization.create).not.toHaveBeenCalled();
    });

    it('refuses a fourth request waiting for review', async () => {
      prisma.$queryRaw.mockResolvedValue([]);
      prisma.organization.count.mockResolvedValue(3);

      await expect(service.request('u-1', input)).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.organization.create).not.toHaveBeenCalled();
    });

    it('creates a PENDING institution for the caller, behind the lock', async () => {
      prisma.$queryRaw.mockResolvedValue([]);
      prisma.organization.count.mockResolvedValue(2);
      prisma.organization.create.mockResolvedValue({ id: 'org-2' });

      await service.request('u-1', input);

      expect(prisma.organization.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            name: 'Cedar Institute',
            shortName: 'CI',
            kind: 'UNIVERSITY',
            city: null,
            website: null,
            status: 'PENDING',
            requestedById: 'u-1',
          },
        }),
      );
      expect(prisma.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(
        prisma.$queryRaw.mock.invocationCallOrder[0] as number,
      );
    });
  });
});
