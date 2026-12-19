import {
  ExecutionContext,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { PrismaService } from '../../database/prisma.service';
import { NON_MEMBERS_ALLOWED_KEY, WORKSPACE_ROLE_KEY } from '../decorators';
import { WorkspaceGuard } from './workspace.guard';

describe('WorkspaceGuard', () => {
  const workspaceId = '01890a5d-ac96-774b-bcce-b302099a8057';
  const userId = '01890a5d-ac96-774b-bcce-b302099a8058';
  const findUnique = jest.fn();
  const prisma = { membership: { findUnique } } as unknown as PrismaService;
  const handler = () => undefined;
  const controller = class {};
  // Decorators on the route handler, and on its controller class
  let metadata: Record<string, unknown>;
  let classMetadata: Record<string, unknown>;
  const reflector = {
    get: (key: string, target: unknown) =>
      target === handler ? metadata[key] : classMetadata[key],
    getAllAndOverride: (key: string) => metadata[key] ?? classMetadata[key],
  } as unknown as Reflector;
  const guard = new WorkspaceGuard(reflector, prisma);

  const requestFor = (params: Record<string, string>, signedIn = true) => ({
    params,
    user: signedIn ? { id: userId } : undefined,
    workspace: undefined as unknown,
  });
  const context = (request: object) =>
    ({
      getHandler: () => handler,
      getClass: () => controller,
      switchToHttp: () => ({ getRequest: () => request }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    metadata = {};
    classMetadata = {};
    findUnique.mockReset();
  });

  it('hands a member the workspace and their role', async () => {
    findUnique.mockResolvedValue({ role: 'MEMBER' });
    const request = requestFor({ workspaceId });

    await expect(guard.canActivate(context(request))).resolves.toBe(true);
    expect(request.workspace).toEqual({ workspaceId, userId, role: 'MEMBER' });
    expect(findUnique).toHaveBeenCalledWith({
      where: { workspaceId_userId: { workspaceId, userId } },
      select: { role: true },
    });
  });

  it('answers a non-member 404, as if the workspace did not exist', async () => {
    findUnique.mockResolvedValue(null);
    const request = requestFor({ workspaceId });

    await expect(guard.canActivate(context(request))).rejects.toThrow(
      NotFoundException,
    );
    expect(request.workspace).toBeUndefined();
  });

  it('answers a member below the required role 403', async () => {
    metadata[WORKSPACE_ROLE_KEY] = 'ADMIN';
    findUnique.mockResolvedValue({ role: 'MODERATOR' });

    await expect(
      guard.canActivate(context(requestFor({ workspaceId }))),
    ).rejects.toThrow(ForbiddenException);
  });

  it('lets a higher role through a lower requirement', async () => {
    metadata[WORKSPACE_ROLE_KEY] = 'MODERATOR';
    findUnique.mockResolvedValue({ role: 'ADMIN' });

    await expect(
      guard.canActivate(context(requestFor({ workspaceId }))),
    ).resolves.toBe(true);
  });

  it('answers 404 for an id that is not a UUID, without a query', async () => {
    await expect(
      guard.canActivate(context(requestFor({ workspaceId: 'not-a-uuid' }))),
    ).rejects.toThrow(NotFoundException);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('answers 404 when nobody is signed in (a @Public() route)', async () => {
    await expect(
      guard.canActivate(context(requestFor({ workspaceId }, false))),
    ).rejects.toThrow(NotFoundException);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('leaves routes without :workspaceId alone', async () => {
    await expect(
      guard.canActivate(context(requestFor({ id: workspaceId }))),
    ).resolves.toBe(true);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('lets non-members reach a @NonMembersAllowed() route', async () => {
    metadata[NON_MEMBERS_ALLOWED_KEY] = true;
    const request = requestFor({ workspaceId });

    await expect(guard.canActivate(context(request))).resolves.toBe(true);
    expect(findUnique).not.toHaveBeenCalled();
    expect(request.workspace).toBeUndefined();
  });

  it('ignores @NonMembersAllowed() on a controller class', async () => {
    classMetadata[NON_MEMBERS_ALLOWED_KEY] = true;
    findUnique.mockResolvedValue(null);

    await expect(
      guard.canActivate(context(requestFor({ workspaceId }))),
    ).rejects.toThrow(NotFoundException);
    expect(findUnique).toHaveBeenCalled();
  });

  it('reads @WorkspaceRole() from the controller class too', async () => {
    classMetadata[WORKSPACE_ROLE_KEY] = 'ADMIN';
    findUnique.mockResolvedValue({ role: 'MEMBER' });

    await expect(
      guard.canActivate(context(requestFor({ workspaceId }))),
    ).rejects.toThrow(ForbiddenException);
  });
});
