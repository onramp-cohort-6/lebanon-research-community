import { SetMetadata } from '@nestjs/common';

export const PLATFORM_ADMIN_KEY = 'platformAdmin';

/**
 * Restricts a route to platform admins (`User.isPlatformAdmin`).
 *
 * There are no global roles: workspace roles live on memberships and
 * institution rights on `OrganizationAdmin` rows, so those checks belong in
 * the service that owns the resource.
 *
 * @example
 * @PlatformAdmin()
 * @Get('organizations')
 * findAll() { ... }
 */
export const PlatformAdmin = () => SetMetadata(PLATFORM_ADMIN_KEY, true);
