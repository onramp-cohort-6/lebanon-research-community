import type { VerificationQueueResponse } from '@repo/contracts';
import {
  achievementWorld,
  type AchievementWorld,
} from './achievement-fixtures';

// The verification queue and decisions by institution admins (task-12),
// through the real API
describe('Achievements: verification by the named institution (e2e)', () => {
  let w: AchievementWorld;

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
    await ask('layla', { institutionId: aub, title: 'First asked' });
    await ask('omar', { institutionId: aub, title: 'Second asked' });
    await ask('layla', {
      institutionId: aub,
      unitId: cs,
      title: 'Asked of CS',
    });
    await ask('omar', {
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
      { id: w.org.aub, name: `Test AUB ${w.run}`, shortName: 'AUB' },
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
});
