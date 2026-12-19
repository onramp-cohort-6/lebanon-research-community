import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthenticatedRequest } from '../guards/auth.guard';
import type { WorkspaceScope } from '../guards/workspace.guard';

/**
 * The workspace of a `/workspaces/:workspaceId/...` route and the caller's
 * role in it, checked by WorkspaceGuard. Pass it to the service, which reaches
 * tenant tables through `prisma.forWorkspace(scope.workspaceId, scope.userId, ...)`.
 *
 * @example
 * @Get('workspaces/:workspaceId/members')
 * members(@CurrentWorkspace() scope: WorkspaceScope) { ... }
 */
export const CurrentWorkspace = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): WorkspaceScope => {
    const scope = ctx
      .switchToHttp()
      .getRequest<AuthenticatedRequest>().workspace;
    if (!scope) {
      throw new Error(
        '@CurrentWorkspace() needs a :workspaceId route checked by WorkspaceGuard',
      );
    }
    return scope;
  },
);
