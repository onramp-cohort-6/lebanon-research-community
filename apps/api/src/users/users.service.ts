import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { AuthService } from '../auth/auth.service';
import { FilesService } from '../files/files.service';
import { subtopicIds } from '../topics/subtopic-slugs';
import type { MeUpdateBody, UserResponse } from '@repo/contracts';

const institutionNotListed = () =>
  new BadRequestException(
    'Choose an institution from the list. New institutions are added after a platform admin approves them.',
  );

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
    private readonly filesService: FilesService,
  ) {}

  /** Makes an uploaded AVATAR file the profile photo; the old one is deleted. */
  async setAvatar(userId: string, fileId: string): Promise<UserResponse> {
    await this.filesService.requireReady(userId, fileId, 'AVATAR');
    await this.replaceAvatar(userId, fileId);
    return this.authService.me(userId);
  }

  async removeAvatar(userId: string): Promise<UserResponse> {
    await this.replaceAvatar(userId, null);
    return this.authService.me(userId);
  }

  private async replaceAvatar(userId: string, fileId: string | null) {
    const previous = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        avatarFile: { select: { id: true, objectKey: true, ownerId: true } },
      },
    });
    await this.prisma.user.update({
      where: { id: userId },
      data: { avatarFileId: fileId },
    });

    const old = previous.avatarFile;
    if (old && old.id !== fileId) {
      // Best effort: if this fails, the hourly cleanup removes unused avatars
      await this.filesService.remove(old).catch((error: unknown) => {
        this.logger.warn(`Old avatar ${old.id} not removed: ${String(error)}`);
      });
    }
  }

  /**
   * Saves the first-visit form or a later profile edit. The first time, it
   * marks the account as onboarded; no workspace is created (a user's own
   * papers are reading lists, task-63). An organizationId becomes the primary
   * affiliation; the previous primary stays as a secondary affiliation. null
   * removes the primary affiliation and promotes no other.
   * `interests` replaces the whole set; left out, the set is kept.
   */
  async updateMe(userId: string, body: MeUpdateBody): Promise<UserResponse> {
    // An institution that is no longer active is accepted only to edit the
    // title of the caller's primary affiliation there
    let titleOnly = false;
    if (body.organizationId) {
      const organization = await this.prisma.organization.findUnique({
        where: { id: body.organizationId },
        select: { status: true },
      });
      if (organization?.status !== 'ACTIVE') {
        const primary = await this.prisma.affiliation.findFirst({
          where: {
            userId,
            organizationId: body.organizationId,
            isPrimary: true,
          },
          select: { userId: true },
        });
        if (!primary) throw institutionNotListed();
        titleOnly = true;
      }
    }

    const current = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { onboardedAt: true },
    });
    const profile = {
      headline: body.headline ?? null,
      city: body.city ?? null,
      isAbroad: body.isAbroad,
    };

    const firstSave = current.onboardedAt === null;
    const interests =
      body.interests && (await subtopicIds(this.prisma, body.interests));

    await this.prisma.forUser(userId, async (tx) => {
      // First: it locks the user's row, so two saves cannot both add their
      // interests and end up with more than the limit
      await tx.user.update({
        where: { id: userId },
        data: {
          name: body.name,
          onboardedAt: firstSave ? new Date() : current.onboardedAt,
        },
      });
      await tx.researcherProfile.upsert({
        where: { userId },
        create: { userId, ...profile },
        update: profile,
      });
      if (interests) {
        await tx.researcherInterest.deleteMany({ where: { userId } });
        await tx.researcherInterest.createMany({
          data: interests.map((subtopicId) => ({ userId, subtopicId })),
        });
      }
      if (body.organizationId === null) {
        await tx.affiliation.deleteMany({
          where: { userId, isPrimary: true },
        });
      } else if (titleOnly) {
        // Conditional: another save may have changed the primary since the check
        const { count } = await tx.affiliation.updateMany({
          where: {
            userId,
            organizationId: body.organizationId,
            isPrimary: true,
          },
          data: { title: body.title ?? null },
        });
        if (count === 0) throw institutionNotListed();
      } else if (body.organizationId) {
        // Clear the old primary first: a partial unique index allows one
        await tx.affiliation.updateMany({
          where: { userId, isPrimary: true },
          data: { isPrimary: false },
        });
        await tx.affiliation.upsert({
          where: {
            userId_organizationId: {
              userId,
              organizationId: body.organizationId,
            },
          },
          create: {
            userId,
            organizationId: body.organizationId,
            title: body.title ?? null,
            isPrimary: true,
          },
          update: { title: body.title ?? null, isPrimary: true },
        });
      }
    });

    return this.authService.me(userId);
  }
}
