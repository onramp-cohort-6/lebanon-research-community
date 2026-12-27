import type {
  AchievementResponse,
  VerificationQueueResponse,
} from '@repo/contracts';
import {
  achievementWorld,
  type AchievementWorld,
} from './achievement-fixtures';
import { ownerPrisma } from './owner-prisma';

// The verification queue and decisions by institution admins (task-12),
// through the real API
describe('Achievements: verification by the named institution (e2e)', () => {
  let w: AchievementWorld;
  let toVerify: string;
  let toReject: string;
  let csEntry: string;
  let physicsEntry: string;

  beforeAll(async () => {
    w = await achievementWorld();
    const ask = async (who: string, extra: object) => {
      const a = await w.log(who, extra);
      await w
        .as(who)
        .post(`/achievements/${a.id}/request-verification`)
        .expect(200);
      return a.id;
    };
    const { aub, cs, physics } = w.org;
    toVerify = await ask('layla', { institutionId: aub, title: 'First asked' });
    toReject = await ask('omar', { institutionId: aub, title: 'Second asked' });
    csEntry = await ask('layla', {
      institutionId: aub,
      unitId: cs,
      title: 'Asked of CS',
    });
    physicsEntry = await ask('omar', {
      institutionId: aub,
      unitId: physics,
      title: 'Asked of Physics',
    });
  });
  afterAll(() => w.close());

  const queue = async (who: string, query = '') =>
    (
      await w
        .as(who)
        .get(`/achievements/verification-queue${query}`)
        .expect(200)
    ).body as VerificationQueueResponse;
  const titles = (body: VerificationQueueResponse) =>
    body.items.map((i) => i.title);
  // A decision names the version the admin saw (its submittedAt); unless a
  // test passes its own, it is the entry's current one
  const review = (who: string, id: string, body: object) => ({
    expect: async (code: number) => {
      const { submittedAt } = await w.prisma.achievement.findUniqueOrThrow({
        where: { id },
      });
      return w
        .as(who)
        .patch(`/achievements/${id}/review`, {
          submittedAt: submittedAt?.toISOString(),
          ...body,
        })
        .expect(code);
    },
  });

  it('is 403 for someone who administers nothing', () =>
    w.as('layla').get('/achievements/verification-queue').expect(403));

  it('is 403 for an institution the caller does not administer', () =>
    w
      .as('lauadmin')
      .get(`/achievements/verification-queue?institutionId=${w.org.aub}`)
      .expect(403));

  it('lists the whole organization, oldest first, for an organization-wide admin', async () => {
    const res = await queue('aubadmin');
    expect(titles(res)).toEqual([
      'First asked',
      'Second asked',
      'Asked of CS',
      'Asked of Physics',
    ]);
    expect(res.counts).toEqual({ pending: 4, verified: 0, rejected: 0 });
    expect(res.institutions).toEqual([
      {
        id: w.org.aub,
        name: `Test AUB ${w.run}`,
        shortName: 'AUB',
        wholeInstitution: true,
      },
    ]);
  });

  it("shows a unit admin only their own unit's entries", async () => {
    const res = await queue('csadmin');
    expect(titles(res)).toEqual(['Asked of CS']);
    expect(res.counts.pending).toBe(1);
  });

  it('filters by type and by title', async () => {
    const patents = await queue('aubadmin', '?type=PATENT');
    expect(titles(patents)).toEqual([]);
    const physics = await queue('aubadmin', '?q=physics');
    expect(titles(physics)).toEqual(['Asked of Physics']);
    // Each tab's count follows the same filters as the rows
    expect(patents.counts).toEqual({ pending: 0, verified: 0, rejected: 0 });
    expect(physics.counts).toEqual({ pending: 1, verified: 0, rejected: 0 });
  });

  it('refuses a decision by an admin of another organization (403), and of another unit', async () => {
    await review('lauadmin', toVerify, { decision: 'VERIFY' }).expect(403);
    await review('csadmin', physicsEntry, { decision: 'VERIFY' }).expect(403);
    await review('csadmin', toVerify, { decision: 'VERIFY' }).expect(403);
    await review('layla', toVerify, { decision: 'VERIFY' }).expect(403);
  });

  it('a rejection needs a reason', () =>
    review('aubadmin', toReject, { decision: 'REJECT' }).expect(400));

  it('verifies, records who and when, and writes an audit row', async () => {
    const res = (
      await review('aubadmin', toVerify, { decision: 'VERIFY' }).expect(200)
    ).body as AchievementResponse;
    expect(res.status).toBe('VERIFIED');
    expect(res.verifiedAt).not.toBeNull();
    const row = await w.prisma.achievement.findUniqueOrThrow({
      where: { id: toVerify },
    });
    expect(row.reviewedById).toBe(w.people.aubadmin);
    const audit = await ownerPrisma().auditLog.findMany({
      where: { detail: { path: ['achievementId'], equals: toVerify } },
    });
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      action: 'ACHIEVEMENT_VERIFIED',
      actorId: w.people.aubadmin,
      workspaceId: null,
    });
  });

  it('rejects with a reason; a unit admin decides on their unit', async () => {
    const res = (
      await review('aubadmin', toReject, {
        decision: 'REJECT',
        reason: 'No DOI to check',
      }).expect(200)
    ).body as AchievementResponse;
    expect(res).toMatchObject({
      status: 'REJECTED',
      rejectionReason: 'No DOI to check',
    });
    await review('csadmin', csEntry, { decision: 'VERIFY' }).expect(200);
    const audit = await ownerPrisma().auditLog.count({
      where: { action: 'ACHIEVEMENT_REJECTED', actorId: w.people.aubadmin },
    });
    expect(audit).toBe(1);
  });

  it('refuses deciding twice (409)', () =>
    review('aubadmin', toVerify, {
      decision: 'REJECT',
      reason: 'Changed my mind',
    }).expect(409));

  it('refuses a decision on a version the admin did not see (409)', async () => {
    // The admin loads the queue, then the owner edits the entry, keeping the
    // institution and unit: it is still pending, but no longer what was seen
    const seen = (await queue('aubadmin')).items.find(
      (i) => i.id === physicsEntry,
    );
    await w
      .as('omar')
      .patch(`/achievements/${physicsEntry}`, {
        ...w.entry,
        title: 'Asked of Physics',
        year: 2024,
        institutionId: w.org.aub,
        unitId: w.org.physics,
      })
      .expect(200);
    await w
      .as('aubadmin')
      .patch(`/achievements/${physicsEntry}/review`, {
        decision: 'VERIFY',
        submittedAt: seen?.submittedAt,
      })
      .expect(409);
    // A decision that names no version is refused outright
    await w
      .as('aubadmin')
      .patch(`/achievements/${physicsEntry}/review`, { decision: 'VERIFY' })
      .expect(400);
    const row = await w.prisma.achievement.findUniqueOrThrow({
      where: { id: physicsEntry },
    });
    expect(row.status).toBe('PENDING');
  });

  it('keeps the history: decided entries, newest first, with who decided', async () => {
    const res = await queue('aubadmin', '?status=VERIFIED');
    expect(titles(res)).toEqual(['Asked of CS', 'First asked']);
    expect(res.items[1]?.reviewedBy).toEqual({
      id: w.people.aubadmin,
      name: 'aubadmin',
    });
    expect(res.counts).toEqual({ pending: 1, verified: 2, rejected: 1 });
  });

  it('an edit of a verified entry sends it back to pending', async () => {
    const res = (
      await w
        .as('layla')
        .patch(`/achievements/${toVerify}`, {
          ...w.entry,
          title: 'First asked, new title',
          institutionId: w.org.aub,
        })
        .expect(200)
    ).body as AchievementResponse;
    expect(res).toMatchObject({
      status: 'PENDING',
      verifiedAt: null,
      rejectionReason: null,
    });
    // The audit log still holds the earlier decision
    expect(
      await ownerPrisma().auditLog.count({
        where: { action: 'ACHIEVEMENT_VERIFIED', actorId: w.people.aubadmin },
      }),
    ).toBe(1);
  });

  it('a rejected entry, once fixed, goes back to pending', async () => {
    const fixed = (
      await w
        .as('omar')
        .patch(`/achievements/${toReject}`, {
          ...w.entry,
          title: 'Second asked',
          proofUrl: 'https://doi.org/10.1/y',
          institutionId: w.org.aub,
        })
        .expect(200)
    ).body as AchievementResponse;
    expect(fixed).toMatchObject({ status: 'PENDING', rejectionReason: null });
  });

  it('an edit that removes the institution makes the entry self-reported', async () => {
    const res = (
      await w
        .as('layla')
        .patch(`/achievements/${toVerify}`, w.entry)
        .expect(200)
    ).body as AchievementResponse;
    expect(res).toMatchObject({
      status: 'SELF_REPORTED',
      institution: null,
      submittedAt: null,
    });
  });
});
