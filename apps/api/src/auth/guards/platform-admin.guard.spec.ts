import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PlatformAdminGuard } from './platform-admin.guard';

describe('PlatformAdminGuard', () => {
  const reflector = { getAllAndOverride: jest.fn() };
  const guard = new PlatformAdminGuard(reflector as unknown as Reflector);
  const context = (user?: { isPlatformAdmin: boolean }) =>
    ({
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    }) as unknown as ExecutionContext;

  it('lets anyone through a route without @PlatformAdmin()', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    expect(guard.canActivate(context({ isPlatformAdmin: false }))).toBe(true);
  });

  it('lets a platform admin through', () => {
    reflector.getAllAndOverride.mockReturnValue(true);
    expect(guard.canActivate(context({ isPlatformAdmin: true }))).toBe(true);
  });

  it('refuses everyone else', () => {
    reflector.getAllAndOverride.mockReturnValue(true);
    expect(() =>
      guard.canActivate(context({ isPlatformAdmin: false })),
    ).toThrow(ForbiddenException);
    expect(() => guard.canActivate(context())).toThrow(ForbiddenException);
  });
});
