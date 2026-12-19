import { SetMetadata } from '@nestjs/common';
import type { MembershipRole } from '@repo/db';

export const WORKSPACE_ROLE_KEY = 'workspaceRole';
export const NON_MEMBERS_ALLOWED_KEY = 'nonMembersAllowed';

/**
 * The lowest workspace role a `/workspaces/:workspaceId/...` route needs
 * (MEMBER < MODERATOR < ADMIN). Without it, any member gets through.
 *
 * @example
 * @WorkspaceRole('ADMIN')
 * @Patch('workspaces/:workspaceId')
 * update(@CurrentWorkspace() scope: WorkspaceScope) { ... }
 */
export const WorkspaceRole = (role: MembershipRole) =>
  SetMetadata(WORKSPACE_ROLE_KEY, role);

/**
 * Lets a route with `:workspaceId` skip the membership check, for what a
 * non-member must reach: the public club card, a join request. The route then
 * gets no `@CurrentWorkspace()` and must not touch tenant tables. Put it on
 * the route handler: on a controller class it is ignored.
 */
export const NonMembersAllowed = () =>
  SetMetadata(NON_MEMBERS_ALLOWED_KEY, true);
