import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { AuthService } from '../auth/auth.service';
import { FilesService } from '../files/files.service';
import type { MeUpdateBody, UserResponse } from '@repo/contracts';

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
      select: { avatarFile: { select: { id: true, objectKey: true } } },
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
   * marks the account as onboarded and creates the user's personal workspace,
   * with the user as its ADMIN. An organizationId becomes the primary
   * affiliation; the previous primary stays as a secondary affiliation.
   */
  async updateMe(userId: string, body: MeUpdateBody): Promise<UserResponse> {
    if (body.organizationId) {
      const organization = await this.prisma.organization.findUnique({
        where: { id: body.organizationId },
        select: { status: true },
      });
      if (organization?.status !== 'ACTIVE') {
        throw new BadRequestException(
          'Choose an institution from the list. New institutions are added after a platform admin approves them.',
        );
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

    await this.prisma.$transaction(async (tx) => {
      if (firstSave) {
        // One per user: the unique key on personal_user_id refuses a second
        await tx.workspace.create({
          data: {
            slug: `personal-${userId}`,
            name: 'Personal library',
            kind: 'PERSONAL',
            joinPolicy: 'INVITE_ONLY',
            founderId: userId,
            personalUserId: userId,
            memberships: { create: { userId, role: 'ADMIN' } },
          },
        });
        this.logger.log(`Personal workspace created for user ${userId}`);
      }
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
      if (body.organizationId) {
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
