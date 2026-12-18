import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { MembershipRole } from '@repo/db';
import { z } from 'zod';
import { PrismaService } from '../../database/prisma.service';
import { NON_MEMBERS_ALLOWED_KEY, WORKSPACE_ROLE_KEY } from '../decorators';
import type { AuthenticatedRequest } from './auth.guard';

/** The workspace a request acts in, and the caller's role there. */
export interface WorkspaceScope {
  workspaceId: string;
  userId: string;
  role: MembershipRole;
}

const ROLE_RANK: Record<MembershipRole, number> = {
  MEMBER: 1,
  MODERATOR: 2,
  ADMIN: 3,
};

const workspaceIdSchema = z.uuid();

/**
 * Resolves the tenant on every `/workspaces/:workspaceId/...` route, in one
 * place: the caller must be a member, with at least the `@WorkspaceRole()`.
 * Runs after AuthGuard, which sets `request.user`. A route without
 * `:workspaceId` is not a tenant route and passes untouched.
 *
 * A non-member gets the same 404 as for a workspace that does not exist, so
 * outsiders cannot tell a private club is there (PROJECT_CONTEXT.md §12).
 */
@Injectable()
export class WorkspaceGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const workspaceId = request.params?.workspaceId;
    if (workspaceId === undefined) return true;
    if (typeof workspaceId !== 'string') throw this.notFound();

    // Read from the handler only: on a class it would silently open every
    // route added to that controller later
    if (
      this.reflector.get<boolean | undefined>(
        NON_MEMBERS_ALLOWED_KEY,
        context.getHandler(),
      )
    ) {
      return true;
    }

    const user = request.user;
    if (!user || !workspaceIdSchema.safeParse(workspaceId).success) {
      throw this.notFound();
    }
    // The membership lookup is how the scope is resolved, so it is the one
    // tenant read outside forWorkspace
    const membership = await this.prisma.membership.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: user.id } },
      select: { role: true },
    });
    if (!membership) throw this.notFound();

    const required = this.reflector.getAllAndOverride<
      MembershipRole | undefined
    >(WORKSPACE_ROLE_KEY, [context.getHandler(), context.getClass()]);
    if (required && ROLE_RANK[membership.role] < ROLE_RANK[required]) {
      throw new ForbiddenException(
        `Only a workspace ${required.toLowerCase()} can do this.`,
      );
    }

    request.workspace = { workspaceId, userId: user.id, role: membership.role };
    return true;
  }

  private notFound() {
    return new NotFoundException('Workspace not found.');
  }
}
