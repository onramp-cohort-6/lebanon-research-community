import { PrismaClient } from '../../src/generated/prisma/client';
import {
  ACHIEVEMENTS,
  CONNECTIONS,
  RATINGS,
  SEED_RANKING_WEIGHT,
} from './demoData';
import { WORKSPACES } from './seedWorkspaces';

const DAY = 24 * 60 * 60 * 1000;

const userIds = async (prisma: PrismaClient) => {
  const users = await prisma.user.findMany({
    select: { id: true, email: true },
  });
  const byEmail = new Map(users.map((u) => [u.email, u.id]));
  return (email: string) => {
    const id = byEmail.get(email);
    if (!id) throw new Error(`Unknown person "${email}"`);
    return id;
  };
};

/** Achievements, some verified by an institution's admin; safe to re-run. */
export async function seedAchievements(
  prisma: PrismaClient,
  institutions: Map<string, string>,
) {
  const user = await userIds(prisma);
  for (const seed of ACHIEVEMENTS) {
    const submittedAt = new Date(Date.now() - 10 * DAY);
    const organizationId = seed.institution
      ? institutions.get(seed.institution)
      : undefined;
    if (seed.institution && !organizationId) {
      throw new Error(`Unknown institution "${seed.institution}"`);
    }
    await prisma.achievement.upsert({
      where: { id: seed.id },
      create: {
        id: seed.id,
        userId: user(seed.owner),
        type: seed.type,
        title: seed.title,
        year: seed.year,
        organizationId: organizationId ?? null,
        ...(seed.verifiedBy
          ? {
              status: 'VERIFIED',
              submittedAt,
              reviewedAt: new Date(submittedAt.getTime() + DAY),
              reviewedById: user(seed.verifiedBy),
            }
          : seed.pending
            ? { status: 'PENDING', submittedAt }
            : { status: 'SELF_REPORTED' }),
      },
      update: {},
    });
  }
  console.log(`Seeded ${ACHIEVEMENTS.length} achievements`);
}

/** Connections, two of them waiting for an answer; safe to re-run. */
export async function seedConnections(prisma: PrismaClient) {
  const user = await userIds(prisma);
  for (const seed of CONNECTIONS) {
    const requesterId = user(seed.from);
    // Stored as a sorted pair, like ConnectionsService does
    const [userLowId, userHighId] = [requesterId, user(seed.to)].sort();
    const requestedAt = new Date(Date.now() - seed.daysAgo * DAY);
    await prisma.connection.upsert({
      where: { userLowId_userHighId: { userLowId, userHighId } },
      create: {
        userLowId,
        userHighId,
        requesterId,
        status: seed.accepted ? 'ACCEPTED' : 'PENDING',
        requestedAt,
        respondedAt: seed.accepted
          ? new Date(requestedAt.getTime() + DAY / 2)
          : null,
      },
      update: {}, // an answered request is kept; a removed one comes back
    });
  }
  console.log(`Seeded ${CONNECTIONS.length} connections`);
}

/**
 * Club ratings, then the seeded clubs' counters and rank, counted from
 * club_rating the way the nightly job does (ranking.service.ts), so a rating
 * someone gave by hand is kept and a re-run changes nothing.
 */
export async function seedRatings(prisma: PrismaClient) {
  const user = await userIds(prisma);
  const slugs = WORKSPACES.map((w) => w.slug);
  await prisma.$transaction(async (tx) => {
    // Locked first, as a rating does, so none lands between count and update
    const clubs = await tx.$queryRaw<{ id: string; slug: string }[]>`
      SELECT id::text AS id, slug FROM "public"."workspace"
      WHERE slug = ANY(${slugs}) ORDER BY id FOR UPDATE`;
    const club = new Map(clubs.map((c) => [c.slug, c.id]));
    for (const { club: slug, by, ...scores } of RATINGS) {
      const workspaceId = club.get(slug);
      if (!workspaceId) throw new Error(`Unknown club "${slug}"`);
      const userId = user(by);
      const member = await tx.membership.findUnique({
        where: { workspaceId_userId: { workspaceId, userId } },
        select: { role: true },
      });
      // Someone left the club or became its admin while trying the app
      if (!member || member.role === 'ADMIN') continue;
      await tx.clubRating.upsert({
        where: { workspaceId_userId: { workspaceId, userId } },
        create: { workspaceId, userId, ...scores },
        update: {},
      });
    }
    await tx.$executeRaw`
      UPDATE "public"."workspace" w SET
        rating_count = t.rating_count, rating_sum = t.rating_sum,
        clarity_count = t.clarity_count, clarity_sum = t.clarity_sum,
        activity_count = t.activity_count, activity_sum = t.activity_sum,
        mentorship_count = t.mentorship_count, mentorship_sum = t.mentorship_sum
      FROM app.club_rating_totals(${clubs.map((c) => c.id)}::uuid[]) t
      WHERE w.id = t.workspace_id`;
    await tx.$executeRaw`
      UPDATE "public"."workspace" w SET
        rank_score = (w.rating_sum + ${SEED_RANKING_WEIGHT}::int * platform.c)
                     / (w.rating_count + ${SEED_RANKING_WEIGHT}::int)
      FROM (
        SELECT COALESCE(SUM(rating_sum)::float8 / NULLIF(SUM(rating_count), 0), 0) AS c
        FROM "public"."workspace"
      ) platform
      WHERE w.slug = ANY(${slugs})`;
  });
  console.log(`Seeded ${RATINGS.length} club ratings`);
}
