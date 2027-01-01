import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  PaperReviewDecideRequest,
  PaperReviewListRequest,
  PaperReviewListResponse,
  PaperReviewReason,
  PaperReviewResponse,
} from '@repo/contracts';
import type { Prisma } from '@repo/db';
import { decodeCursor, encodeCursor } from '../connections/connections.service';
import { PrismaService } from '../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

const PAGE_SIZE = 20;

const person = { select: { id: true, name: true } } as const;

const itemSelect = {
  id: true,
  reason: true,
  decision: true,
  note: true,
  createdAt: true,
  decidedAt: true,
  decidedBy: person,
  submission: {
    select: {
      authorPosition: true,
      submitter: {
        select: {
          id: true,
          name: true,
          profile: { select: { headline: true } },
          affiliations: {
            where: { isPrimary: true },
            select: { organization: { select: { name: true } } },
          },
        },
      },
      paper: {
        select: {
          id: true,
          title: true,
          venue: true,
          year: true,
          doi: true,
          arxivId: true,
          authors: {
            select: { position: true, name: true },
            orderBy: { position: 'asc' },
          },
          authorships: { select: { position: true, user: person } },
        },
      },
    },
  },
} satisfies Prisma.PaperReviewItemSelect;

type ItemRow = Prisma.PaperReviewItemGetPayload<{ select: typeof itemSelect }>;

/** What app.decide_paper_review() answers. */
interface Outcome {
  outcome: 'DONE' | 'NOT_FOUND' | 'DECIDED' | 'OWN' | 'NO_AUTHOR' | 'HELD';
  submission_id: string;
  submitter_id: string;
  paper_id: string;
  moved_from: string | null;
}

/** The platform admins' queue of papers a person must decide on (task-114). */
@Injectable()
export class PaperReviewsService {
  private readonly logger = new Logger(PaperReviewsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  list(
    adminId: string,
    { status, cursor }: PaperReviewListRequest,
  ): Promise<PaperReviewListResponse> {
    const open = status === 'OPEN';
    const after = decodeCursor(cursor);
    return this.prisma.forUser(adminId, async (tx) => {
      const rows = await tx.paperReviewItem.findMany({
        where: {
          decision: open ? null : { not: null },
          ...(after &&
            (open
              ? {
                  OR: [
                    { createdAt: { gt: after.at } },
                    { createdAt: after.at, id: { gt: after.id } },
                  ],
                }
              : {
                  OR: [
                    { decidedAt: { lt: after.at } },
                    { decidedAt: after.at, id: { lt: after.id } },
                  ],
                })),
        },
        orderBy: open
          ? [{ createdAt: 'asc' }, { id: 'asc' }]
          : [{ decidedAt: 'desc' }, { id: 'desc' }],
        take: PAGE_SIZE + 1,
        select: itemSelect,
      });
      const page = rows.slice(0, PAGE_SIZE);
      const last = page.at(-1);
      return {
        items: page.map(toResponse),
        nextCursor:
          last && rows.length > PAGE_SIZE
            ? encodeCursor({
                at: open ? last.createdAt : last.decidedAt!,
                id: last.id,
              })
            : null,
        openCount: await tx.paperReviewItem.count({
          where: { decision: null },
        }),
      };
    });
  }

  /**
   * One admin's decision. The database function locks the entry, so of two
   * admins deciding at once the first stands and the second gets a 409. The
   * audit log and the notifications are written with it or not at all.
   */
  async decide(
    adminId: string,
    id: string,
    input: PaperReviewDecideRequest,
  ): Promise<void> {
    const accept = input.decision === 'ACCEPT';
    const notificationIds = await this.prisma.forUser(adminId, async (tx) => {
      const [result] = await tx.$queryRaw<Outcome[]>`
        SELECT * FROM app.decide_paper_review(
          ${id}::uuid, ${accept}::boolean,
          ${accept ? input.authorPosition : null}::int,
          ${accept ? (input.replacesUserId ?? null) : null}::uuid,
          ${accept ? null : input.reason}::text)`;
      refuseUnlessDone(result?.outcome);
      const { submission_id, submitter_id, paper_id, moved_from } = result!;
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          workspaceId: null, // a paper belongs to no club
          action: accept ? 'PAPER_ACCEPTED' : 'PAPER_REFUSED',
          detail: {
            reviewItemId: id,
            submissionId: submission_id,
            submitterId: submitter_id,
            paperId: paper_id,
            ...(accept
              ? {
                  authorPosition: input.authorPosition,
                  movedFromUserId: moved_from,
                }
              : { reason: input.reason }),
          },
        },
      });
      const { title } = await tx.paper.findUniqueOrThrow({
        where: { id: paper_id },
        select: { title: true },
      });
      // The reason comes first, so a long title never cuts it off
      const told = [
        await this.notifications.create(tx, {
          userId: submitter_id,
          workspaceId: null,
          kind: accept ? 'PAPER_ACCEPTED' : 'PAPER_REFUSED',
          text: accept
            ? `Your paper is on your profile: "${title}"`
            : `Your paper was not accepted. ${input.reason} ("${title}")`,
          href: accept ? `/papers/${paper_id}` : `/community/${submitter_id}`,
          key: `paper-review:${id}`,
          email: true,
        }),
      ];
      if (moved_from) {
        told.push(
          await this.notifications.create(tx, {
            userId: moved_from,
            workspaceId: null,
            kind: 'PAPER_REFUSED',
            text: `A paper is no longer on your profile, because we found that this author is someone else: "${title}"`,
            href: `/community/${moved_from}`,
            key: `paper-review:${id}:moved`,
            email: true,
          }),
        );
      }
      return told;
    });
    await this.notifications.dispatch(notificationIds, null);
    this.logger.log(
      `paper review ${id} ${accept ? 'accepted' : 'refused'} by ${adminId}`,
    );
  }
}

function refuseUnlessDone(outcome: Outcome['outcome'] | undefined): void {
  switch (outcome) {
    case 'DONE':
      return;
    case 'DECIDED':
      throw new ConflictException(
        'Another admin already decided on this paper.',
      );
    case 'HELD':
      throw new ConflictException(
        'Who has this author changed. Reload the queue and decide again.',
      );
    case 'OWN':
      throw new ForbiddenException(
        'You cannot decide on your own paper, or on an author you have.',
      );
    case 'NO_AUTHOR':
      throw new BadRequestException('That author is not on this paper.');
    default:
      throw new NotFoundException('This paper is no longer in the queue.');
  }
}

function toResponse({ submission, ...item }: ItemRow): PaperReviewResponse {
  const { submitter, authorPosition } = submission;
  const { authors, authorships, ...paper } = submission.paper;
  return {
    id: item.id,
    reason: item.reason as PaperReviewReason,
    createdAt: item.createdAt.toISOString(),
    submitter: {
      id: submitter.id,
      name: submitter.name,
      headline: submitter.profile?.headline ?? '',
      affiliation: submitter.affiliations[0]?.organization.name ?? null,
    },
    paper: {
      ...paper,
      authors: authors.map((author) => ({
        ...author,
        account:
          authorships.find((a) => a.position === author.position)?.user ?? null,
      })),
    },
    suggestedPosition: authorPosition,
    decision: item.decision as PaperReviewResponse['decision'],
    note: item.note,
    decidedBy: item.decidedBy,
    decidedAt: item.decidedAt?.toISOString() ?? null,
  };
}
