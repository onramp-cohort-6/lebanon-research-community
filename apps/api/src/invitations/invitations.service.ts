import { InjectQueue } from '@nestjs/bullmq';
import {
  ConflictException,
  ForbiddenException,
  GoneException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  workspaceKindSchema,
  type InvitationCreateRequest,
  type InvitationListResponse,
  type InvitationPreviewResponse,
  type WorkspaceSummaryResponse,
} from '@repo/contracts';
import type { Queue } from 'bullmq';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { PrismaService } from '../database/prisma.service';
import { MAIL_JOBS, MAIL_QUEUE } from '../mail/mail.constants';
import type { SendInvitationJobData } from '../mail/mail.processor';
import { ResearchersService } from '../researchers/researchers.service';
import {
  assertInvitationOpen,
  hashInvitationToken,
  invitationExpiry,
  newInvitationToken,
} from './invitation-rules';

const ALREADY_A_MEMBER = 'You are already a member of this club.';
const LINK_DOES_NOT_WORK =
  'This link does not work for your account. The invitation was withdrawn or replaced, or sent to another address.';

const isUniqueViolation = (error: unknown) =>
  (error as { code?: string }).code === 'P2002';

/** The signed-in person an invitation must be addressed to. */
export type Invitee = { id: string; email: string };

const sentTo = (invitee: Invitee) => ({
  OR: [{ userId: invitee.id }, { email: invitee.email }],
});

/**
 * The last invitation a club sent this person, whether to their account or to
 * their email: the only one that counts. The two are separate rows, and an
 * admin is not told they are the same person, so an older one can stay open.
 */
const newestFor = (invitee: Invitee, workspaceId: string) => ({
  where: { workspaceId, ...sentTo(invitee) },
  orderBy: [{ createdAt: 'desc' as const }, { id: 'desc' as const }],
  select: { id: true },
});

/**
 * Invitations to a club (task-14). An admin's side runs in forWorkspace like
 * any tenant table. The invited person is not a member yet, so they find their
 * own invitation by its token in forUser: row-level security shows a person
 * only the invitations sent to their account or their email.
 */
@Injectable()
export class InvitationsService {
  private readonly logger = new Logger(InvitationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly researchers: ResearchersService,
    @InjectQueue(MAIL_QUEUE) private readonly mailQueue: Queue,
  ) {}

  /** The invitations still waiting for an answer, newest first. */
  async list(scope: WorkspaceScope): Promise<InvitationListResponse> {
    const rows = await this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      (tx) =>
        tx.invitation.findMany({
          where: { acceptedAt: null, expiresAt: { gt: new Date() } },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: {
            id: true,
            user: { select: { id: true, name: true } },
            email: true,
            role: true,
            expiresAt: true,
            createdAt: true,
          },
        }),
    );
    return {
      invitations: rows.map((row) => ({
        ...row,
        expiresAt: row.expiresAt.toISOString(),
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  /**
   * Invites a person or an address and queues the email. An invitation still
   * waiting for the same one is replaced, which is also how an admin sends a
   * lost email again. One sent to the same person in the other form (account or
   * email) stays listed, but its link stops working: see newestFor.
   */
  async create(
    scope: WorkspaceScope,
    body: InvitationCreateRequest,
  ): Promise<void> {
    if (
      body.by === 'USER' &&
      !(await this.researchers.isVisible(body.userId))
    ) {
      throw new NotFoundException('Researcher not found.');
    }
    const addressee =
      body.by === 'USER' ? { userId: body.userId } : { email: body.email };
    const token = newInvitationToken();

    const invitationId = await this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      async (tx) => {
        if (body.by === 'USER') {
          const member = await tx.membership.findFirst({
            where: { userId: body.userId },
            select: { userId: true },
          });
          if (member) {
            throw new ConflictException(
              'This person is already a member of the club.',
            );
          }
        }
        await tx.invitation.deleteMany({
          where: { ...addressee, acceptedAt: null },
        });
        try {
          const created = await tx.invitation.create({
            data: {
              ...addressee,
              workspaceId: scope.workspaceId,
              role: body.role,
              tokenHash: hashInvitationToken(token),
              invitedById: scope.userId,
              expiresAt: invitationExpiry(new Date()),
            },
            select: { id: true },
          });
          return created.id;
        } catch (error) {
          // Another admin invited the same one at the same moment
          if (!isUniqueViolation(error)) throw error;
          throw new ConflictException('They have just been invited.');
        }
      },
    );

    const job: SendInvitationJobData = {
      workspaceId: scope.workspaceId,
      invitedById: scope.userId,
      invitationId,
      token,
    };
    await this.mailQueue.add(MAIL_JOBS.SEND_INVITATION, job);
    this.logger.log(
      `user ${scope.userId} sent invitation ${invitationId} (${body.role}) for workspace ${scope.workspaceId}`,
    );
  }

  /** Withdraws an invitation nobody accepted: its link stops working. */
  async withdraw(scope: WorkspaceScope, invitationId: string): Promise<void> {
    const { count } = await this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      (tx) =>
        tx.invitation.deleteMany({
          where: { id: invitationId, acceptedAt: null },
        }),
    );
    if (count === 0) throw new NotFoundException('Invitation not found.');
    this.logger.log(
      `user ${scope.userId} withdrew invitation ${invitationId} of workspace ${scope.workspaceId}`,
    );
  }

  /** What the link offers, for the person it was sent to. */
  async preview(
    invitee: Invitee,
    token: string,
  ): Promise<InvitationPreviewResponse> {
    const { workspace, role, invitedBy, expiresAt } = await this.openInvitation(
      invitee,
      token,
    );
    return {
      workspace: {
        slug: workspace.slug,
        name: workspace.name,
        kind: workspaceKindSchema.parse(workspace.kind),
      },
      role,
      invitedBy: invitedBy?.name || null,
      expiresAt: expiresAt.toISOString(),
    };
  }

  /** Makes the invited person a member with the invitation's role, once. */
  async accept(
    invitee: Invitee,
    token: string,
  ): Promise<WorkspaceSummaryResponse> {
    const { id, workspace, role } = await this.openInvitation(invitee, token);
    if (!(await this.researchers.isVisible(invitee.id))) {
      throw new ForbiddenException(
        'Finish your profile before joining a club.',
      );
    }

    await this.prisma.forWorkspace(workspace.id, invitee.id, async (tx) => {
      // Locked until the commit, so a double click or an admin withdrawing it
      // waits here. Raw SQL is not scoped: it filters by workspace_id itself.
      const open = await tx.$queryRaw<{ id: string }[]>`
        SELECT id::text AS id FROM "public"."invitation"
        WHERE id = ${id}::uuid AND workspace_id = ${workspace.id}::uuid
          AND accepted_at IS NULL AND expires_at > now()
        FOR UPDATE`;
      if (open.length === 0) {
        // Changed since it was read above: used or expired, or else withdrawn
        const left = await tx.invitation.findFirst({
          where: { id },
          select: { id: true },
        });
        if (!left) throw new NotFoundException(LINK_DOES_NOT_WORK);
        throw new GoneException('This invitation is no longer open.');
      }
      const newest = await tx.invitation.findFirst(
        newestFor(invitee, workspace.id),
      );
      if (newest?.id !== id) throw new NotFoundException(LINK_DOES_NOT_WORK);

      // Their own request to join, if one was waiting, is answered by this.
      // Before the membership, the order an admin's approval writes the two in,
      // so the two cannot deadlock.
      await tx.joinRequest.deleteMany({
        where: { userId: invitee.id, status: 'PENDING' },
      });
      // Before the invitation is marked used: the membership policy lets a
      // person in only while their invitation is open
      try {
        await tx.membership.create({
          data: { workspaceId: workspace.id, userId: invitee.id, role },
        });
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        throw new ConflictException(ALREADY_A_MEMBER);
      }
      await tx.invitation.updateMany({
        where: { id },
        data: { acceptedAt: new Date() },
      });
    });
    this.logger.log(
      `user ${invitee.id} accepted invitation ${id} and joined workspace ${workspace.id} as ${role}`,
    );
    return {
      id: workspace.id,
      slug: workspace.slug,
      name: workspace.name,
      kind: workspaceKindSchema.parse(workspace.kind),
      role,
    };
  }

  /**
   * The invitation behind a token, if it was sent to this person and is still
   * open. A wrong token, a withdrawn or replaced invitation and someone else's
   * get the same answer, so a forwarded link reveals nothing about the club.
   */
  private async openInvitation(invitee: Invitee, token: string) {
    const invitation = await this.prisma.forUser(invitee.id, async (tx) => {
      const found = await tx.invitation.findFirst({
        where: { tokenHash: hashInvitationToken(token), ...sentTo(invitee) },
        select: {
          id: true,
          role: true,
          expiresAt: true,
          acceptedAt: true,
          workspace: {
            select: { id: true, slug: true, name: true, kind: true },
          },
          invitedBy: { select: { name: true } },
        },
      });
      if (!found) return null;
      // A used one stays "used" (410) below, even if a newer one was sent since
      if (found.acceptedAt) return found;
      const newest = await tx.invitation.findFirst(
        newestFor(invitee, found.workspace.id),
      );
      return newest?.id === found.id ? found : null;
    });
    if (!invitation) throw new NotFoundException(LINK_DOES_NOT_WORK);
    assertInvitationOpen(invitation, new Date());
    return invitation;
  }
}
