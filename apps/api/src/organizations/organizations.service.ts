import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import type { Prisma } from '@repo/db';
import { literal } from '../common/like-pattern';
import { SEARCH_ENGINE } from '../search/search.constants';
import { inOrder, type SearchEngine } from '../search/search-engine';
import type {
  InstitutionListResponse,
  InstitutionRequestCreateRequest,
  InstitutionRequestResponse,
  InstitutionSummary,
  OrganizationDetailResponse,
  OrganizationKind,
  OrganizationListItem,
  OrganizationListRequest,
  OrganizationListResponse,
  OrganizationUnitKind,
} from '@repo/contracts';

const MAX_PENDING_REQUESTS = 3;
const MAX_SEARCH_RESULTS = 20;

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
  private readonly logger = new Logger(OrganizationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(SEARCH_ENGINE) private readonly engine: SearchEngine | null,
  ) {}

  /**
   * Ask for an institution to be listed: a PENDING row for the platform admin.
   * No unique key stops two equal names, so requests take one advisory lock
   * and check behind it.
   */
  async request(
    userId: string,
    input: InstitutionRequestCreateRequest,
  ): Promise<InstitutionRequestResponse> {
    const created = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('institution-requests', 0))`;
      // Raw SQL: Prisma's case-insensitive equals is ILIKE, where % and _ in
      // a name would match other names
      const [same] = await tx.$queryRaw<{ status: string }[]>`
        SELECT status::text AS status FROM organization
        WHERE lower(btrim(name)) = lower(${input.name}) AND status <> 'REJECTED'
        ORDER BY (status = 'ACTIVE') DESC LIMIT 1`;
      if (same) {
        throw new ConflictException(
          same.status === 'ACTIVE'
            ? 'This institution is already listed.'
            : 'This institution has already been requested.',
        );
      }
      const waiting = await tx.organization.count({
        where: { requestedById: userId, status: 'PENDING' },
      });
      if (waiting >= MAX_PENDING_REQUESTS) {
        throw new BadRequestException(
          `You can have up to ${MAX_PENDING_REQUESTS} requests waiting for review.`,
        );
      }
      return tx.organization.create({
        data: {
          name: input.name,
          shortName: input.shortName,
          kind: input.kind,
          city: input.city || null,
          website: input.website ?? null,
          status: 'PENDING',
          requestedById: userId,
        },
        select: { id: true, name: true, shortName: true, status: true },
      });
    });
    this.logger.log(`institution ${created.id} requested by ${userId}`);
    return created;
  }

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

  /**
   * Active institutions: all of them by name, for pickers, or the best matches
   * of a search, from Meilisearch or else from PostgreSQL (task-111).
   */
  async findActive(q?: string): Promise<InstitutionListResponse> {
    if (q) return { institutions: await this.searchActive(q) };
    const institutions = await this.prisma.organization.findMany({
      where: { status: 'ACTIVE' },
      orderBy: { name: 'asc' },
      select: refSelect,
    });
    return { institutions };
  }

  private async searchActive(q: string): Promise<InstitutionSummary[]> {
    const found = await this.engine?.search({
      kind: 'INSTITUTION',
      q,
      limit: MAX_SEARCH_RESULTS,
    });
    if (found) {
      const rows = await this.prisma.organization.findMany({
        where: { id: { in: found.ids }, status: 'ACTIVE' },
        select: refSelect,
      });
      return inOrder(found.ids, rows);
    }
    const contains = (word: string) =>
      ({ contains: literal(word), mode: 'insensitive' }) as const;
    return this.prisma.organization.findMany({
      where: {
        status: 'ACTIVE',
        AND: q.split(/\s+/).map((word) => ({
          OR: [{ name: contains(word) }, { shortName: contains(word) }],
        })),
      },
      orderBy: { name: 'asc' },
      select: refSelect,
      take: MAX_SEARCH_RESULTS,
    });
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

  /**
   * Approve a pending request: the institution is listed and can verify, and
   * whoever asked for it becomes its first admin. With their account gone it
   * would have none, so it is refused.
   */
  async approve(
    id: string,
    approvedById: string,
  ): Promise<OrganizationDetailResponse> {
    return this.resolvePending(
      id,
      approvedById,
      { status: 'ACTIVE', approvedById, approvedAt: new Date() },
      async (tx) => {
        const { requestedById } = await tx.organization.findUniqueOrThrow({
          where: { id },
          select: { requestedById: true },
        });
        // Thrown inside the transaction, so the request stays PENDING
        if (!requestedById) {
          throw new ConflictException(
            'The account that asked for this institution is gone, so it would have no admin. Reject the request instead.',
          );
        }
        await tx.organizationAdmin.createMany({
          data: [{ organizationId: id, userId: requestedById, unitId: null }],
          skipDuplicates: true,
        });
        await tx.auditLog.create({
          data: {
            actorId: approvedById,
            workspaceId: null,
            action: 'INSTITUTION_APPROVED',
            detail: { organizationId: id, firstAdminId: requestedById },
          },
        });
      },
    );
  }

  async reject(
    id: string,
    rejectedById: string,
  ): Promise<OrganizationDetailResponse> {
    return this.resolvePending(
      id,
      rejectedById,
      { status: 'REJECTED' },
      async (tx) => {
        await tx.auditLog.create({
          data: {
            actorId: rejectedById,
            workspaceId: null,
            action: 'INSTITUTION_REJECTED',
            detail: { organizationId: id },
          },
        });
      },
    );
  }

  /**
   * Only PENDING requests can be approved or rejected. Filtering on status
   * in the update itself keeps two admins from acting on the same one, and
   * `record` runs in the same transaction only for the one who won.
   */
  private async resolvePending(
    id: string,
    actorId: string,
    data: Prisma.OrganizationUncheckedUpdateManyInput,
    record: (tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<OrganizationDetailResponse> {
    const decided = await this.prisma.forUser(actorId, async (tx) => {
      const { count } = await tx.organization.updateMany({
        where: { id, status: 'PENDING' },
        data,
      });
      if (count === 0) return false;
      await record(tx);
      return true;
    });

    // Throws NotFoundException if the organization doesn't exist
    const organization = await this.findOne(id);

    if (!decided) {
      throw new ConflictException(
        `This institution is ${organization.status}; only pending requests can be approved or rejected`,
      );
    }
    this.logger.log(
      `institution ${id} ${organization.status.toLowerCase()} by ${actorId}`,
    );
    return organization;
  }
}
