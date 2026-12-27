import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@repo/db';
import type {
  OrganizationAdminListResponse,
  OrganizationAdminsUpdateRequest,
} from '@repo/contracts';
import { PrismaService } from '../database/prisma.service';

/**
 * The admins of a whole institution, managed by themselves. Unit admins are
 * neither listed nor changed, and a platform admin has no special right here.
 */
@Injectable()
export class OrganizationAdminsService {
  private readonly logger = new Logger(OrganizationAdminsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async list(
    userId: string,
    organizationId: string,
  ): Promise<OrganizationAdminListResponse> {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { status: true },
    });
    await this.checkAccess(
      this.prisma,
      userId,
      organizationId,
      organization?.status,
    );
    return this.admins(this.prisma, organizationId);
  }

  /** Make `userIds` exactly the admins of the whole institution. */
  async set(
    userId: string,
    organizationId: string,
    input: OrganizationAdminsUpdateRequest,
  ): Promise<OrganizationAdminListResponse> {
    return this.prisma.forUser(userId, async (tx) => {
      // Changes to one institution's admins queue on its row. The caller's
      // right is read after the lock: an admin removed a moment ago is refused
      const [organization] = await tx.$queryRaw<
        { id: string; status: string }[]
      >`SELECT id::text AS id, status::text AS status FROM organization
        WHERE id = ${organizationId}::uuid FOR UPDATE`;
      await this.checkAccess(tx, userId, organizationId, organization?.status);
      const id = organization!.id;

      const rows = await tx.organizationAdmin.findMany({
        where: { organizationId: id, unitId: null },
        select: { userId: true },
      });
      const current = new Set(rows.map((r) => r.userId));
      const previous = new Set(input.previousUserIds);
      if (
        previous.size !== current.size ||
        [...current].some((u) => !previous.has(u))
      ) {
        throw new ConflictException(
          'The admins changed while you were editing. Reload and try again.',
        );
      }

      const added = input.userIds.filter((u) => !current.has(u));
      const next = new Set(input.userIds);
      const removed = [...current].filter((u) => !next.has(u));

      if (added.length > 0) {
        const known = await tx.user.count({
          where: { id: { in: added }, onboardedAt: { not: null } },
        });
        if (known !== added.length) {
          throw new BadRequestException('Unknown person.');
        }
        await tx.organizationAdmin.createMany({
          data: added.map((u) => ({ organizationId: id, userId: u })),
        });
      }
      if (removed.length > 0) {
        await tx.organizationAdmin.deleteMany({
          where: {
            organizationId: id,
            unitId: null,
            userId: { in: removed },
          },
        });
      }

      const changes = [
        ...added.map((u) => ['INSTITUTION_ADMIN_GRANTED', u] as const),
        ...removed.map((u) => ['INSTITUTION_ADMIN_REMOVED', u] as const),
      ];
      if (changes.length > 0) {
        await tx.auditLog.createMany({
          data: changes.map(([action, target]) => ({
            actorId: userId,
            workspaceId: null,
            action,
            detail: { organizationId: id, userId: target },
          })),
        });
        this.logger.log(
          `institution ${id} admins changed by ${userId}: ${added.length} added, ${removed.length} removed`,
        );
      }
      return this.admins(tx, id);
    });
  }

  // 404 to anyone with no admin row there, as if the institution did not
  // exist; 403 to an admin of some of its units only
  private async checkAccess(
    db: Prisma.TransactionClient,
    userId: string,
    organizationId: string,
    status: string | undefined,
  ): Promise<void> {
    const rows = await db.organizationAdmin.findMany({
      where: { organizationId, userId },
      select: { unitId: true },
    });
    if (rows.length === 0 || status !== 'ACTIVE') {
      throw new NotFoundException('Institution not found.');
    }
    if (!rows.some((r) => r.unitId === null)) {
      throw new ForbiddenException(
        'Only admins of the whole institution can manage its admins.',
      );
    }
  }

  private async admins(
    db: Prisma.TransactionClient,
    organizationId: string,
  ): Promise<OrganizationAdminListResponse> {
    const rows = await db.organizationAdmin.findMany({
      where: { organizationId, unitId: null },
      select: { user: { select: { id: true, name: true, email: true } } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return { admins: rows.map((r) => r.user) };
  }
}
