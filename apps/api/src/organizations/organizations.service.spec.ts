import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { OrganizationsService } from './organizations.service';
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
  const prisma = {
    organization: { findUnique: jest.fn(), updateMany: jest.fn() },
  };

  beforeEach(async () => {
    jest.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrganizationsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<OrganizationsService>(OrganizationsService);
  });

  it('approves a pending organization', async () => {
    prisma.organization.updateMany.mockResolvedValue({ count: 1 });
    prisma.organization.findUnique.mockResolvedValue(row('ACTIVE'));

    await expect(service.approve('org-1', 'admin-1')).resolves.toMatchObject({
      status: 'ACTIVE',
      counts: { affiliations: 0, admins: 1, units: 2 },
      admins: [{ id: 'u-1', unit: null }],
    });
    expect(prisma.organization.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'org-1', status: 'PENDING' } }),
    );
  });

  it('refuses to act on an organization that is not pending', async () => {
    prisma.organization.updateMany.mockResolvedValue({ count: 0 });
    prisma.organization.findUnique.mockResolvedValue(row('REJECTED'));

    await expect(service.approve('org-1', 'admin-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(service.reject('org-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('throws when the organization does not exist', async () => {
    prisma.organization.updateMany.mockResolvedValue({ count: 0 });
    prisma.organization.findUnique.mockResolvedValue(null);

    await expect(service.reject('nope')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
