import type { Prisma } from '@repo/db';
import type { UserResponse } from '@repo/contracts';
import { fileContentPath } from '../files/file-paths';
import { SUBTOPIC_ORDER } from '../topics/subtopic-slugs';

/** What a user row needs loaded to become a UserResponse. */
export const userResponseInclude = {
  affiliations: {
    where: { isPrimary: true },
    take: 1,
    select: {
      title: true,
      organization: { select: { id: true, name: true, shortName: true } },
      unit: { select: { name: true } },
    },
  },
  interests: {
    select: { subtopic: { select: { slug: true, name: true } } },
    orderBy: SUBTOPIC_ORDER,
  },
} satisfies Prisma.UserInclude;

export type UserWithAffiliation = Prisma.UserGetPayload<{
  include: typeof userResponseInclude;
}>;

/** Maps a database user to the shape exposed on the wire. */
export function toUserResponse(user: UserWithAffiliation): UserResponse {
  const primary = user.affiliations[0];
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    isConfirmed: user.isConfirmed,
    isPlatformAdmin: user.isPlatformAdmin,
    onboarded: user.onboardedAt !== null,
    avatarUrl: user.avatarFileId ? fileContentPath(user.avatarFileId) : null,
    primaryAffiliation: primary
      ? {
          organizationId: primary.organization.id,
          organizationName: primary.organization.name,
          organizationShortName: primary.organization.shortName,
          unitName: primary.unit?.name ?? null,
          title: primary.title,
        }
      : null,
    interests: user.interests.map((i) => i.subtopic),
  };
}
