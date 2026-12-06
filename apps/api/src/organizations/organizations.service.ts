import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import type { Prisma } from '@repo/db';
import type {
  InstitutionListResponse,
  OrganizationDetailResponse,
  OrganizationKind,
  OrganizationListItem,
  OrganizationListRequest,
  OrganizationListResponse,
  OrganizationUnitKind,
} from '@repo/contracts';

const userSummarySelect = {
  id: true,
  email: true,
  name: true,
} satisfies Prisma.UserSelect;

const refSelect = {
  id: true,
  name: true,
  shortName: true,
} satisfies Prisma.OrganizationSelect;

const listSelect = {
  ...refSelect,
  kind: true,
  status: true,
  website: true,
  city: true,
  createdAt: true,
  requestedBy: { select: userSummarySelect },
  parent: { select: refSelect },
  _count: { select: { affiliations: true, admins: true, units: true } },
} satisfies Prisma.OrganizationSelect;

const detailSelect = {
  ...listSelect,
  description: true,
  updatedAt: true,
  approvedAt: true,
  approvedBy: { select: userSummarySelect },
  children: { select: refSelect, orderBy: { name: 'asc' } },
  units: {
    select: {
      id: true,
      parentId: true,
      kind: true,
      name: true,
      shortName: true,
      depth: true,
    },
    orderBy: [{ depth: 'asc' }, { name: 'asc' }],
  },
  admins: {
    select: {
      user: { select: userSummarySelect },
      unit: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.OrganizationSelect;

type ListRow = Prisma.OrganizationGetPayload<{ select: typeof listSelect }>;
type DetailRow = Prisma.OrganizationGetPayload<{ select: typeof detailSelect }>;

// kind columns are text + CHECK in the database, so the CHECK guarantees
// these casts; the contracts hold the same lists as Zod enums.
function toListItem(row: ListRow): OrganizationListItem {
  const { _count, ...rest } = row;
  return { ...rest, kind: row.kind as OrganizationKind, counts: _count };
}

function toDetail(row: DetailRow): OrganizationDetailResponse {
  return {
    ...toListItem(row),
    description: row.description,
    updatedAt: row.updatedAt,
    approvedAt: row.approvedAt,
    approvedBy: row.approvedBy,
    children: row.children,
    units: row.units.map((u) => ({
      ...u,
      kind: u.kind as OrganizationUnitKind,
    })),
    admins: row.admins.map((a) => ({ ...a.user, unit: a.unit })),
  };
}

@Injectable()
export class OrganizationsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Every institution, for the platform admin, newest request first. */
  async findAll(
    options: OrganizationListRequest,
  ): Promise<OrganizationListResponse> {
    const { status, page, limit } = options;
    const where = status ? { status } : {};

    const [rows, total] = await Promise.all([
      this.prisma.organization.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: listSelect,
      }),
      this.prisma.organization.count({ where }),
    ]);

    return { organizations: rows.map(toListItem), total };
  }

  /** Active institutions, for pickers and the directory. */
  async findActive(): Promise<InstitutionListResponse> {
    const institutions = await this.prisma.organization.findMany({
      where: { status: 'ACTIVE' },
      orderBy: { name: 'asc' },
      select: refSelect,
    });
    return { institutions };
  }

  async findOne(id: string): Promise<OrganizationDetailResponse> {
    const row = await this.prisma.organization.findUnique({
      where: { id },
      select: detailSelect,
    });
    if (!row) {
      throw new NotFoundException(`Organization with ID ${id} not found`);
    }
    return toDetail(row);
  }

  /** Approve a pending request: the institution is listed and can verify. */
  async approve(
    id: string,
    approvedById: string,
  ): Promise<OrganizationDetailResponse> {
    return this.resolvePending(id, {
      status: 'ACTIVE',
      approvedById,
      approvedAt: new Date(),
    });
  }

  async reject(id: string): Promise<OrganizationDetailResponse> {
    return this.resolvePending(id, { status: 'REJECTED' });
  }

  /**
   * Only PENDING requests can be approved or rejected. Filtering on status
   * in the update itself keeps two admins from acting on the same one.
   */
  private async resolvePending(
    id: string,
    data: Prisma.OrganizationUncheckedUpdateManyInput,
  ): Promise<OrganizationDetailResponse> {
    const { count } = await this.prisma.organization.updateMany({
      where: { id, status: 'PENDING' },
      data,
    });

    // Throws NotFoundException if the organization doesn't exist
    const organization = await this.findOne(id);

    if (count === 0) {
      throw new ConflictException(
        `This institution is ${organization.status}; only pending requests can be approved or rejected`,
      );
    }
    return organization;
  }
}
