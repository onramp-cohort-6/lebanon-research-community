import request from 'supertest';
import type { AchievementListResponse } from '@repo/contracts';
import {
  achievementWorld,
  type AchievementWorld,
} from './achievement-fixtures';

// The owner's side of the achievement ledger (task-12), through the real API
describe('Achievements: the owner (e2e)', () => {
  let w: AchievementWorld;

  beforeAll(async () => {
    w = await achievementWorld();
  });
  afterAll(() => w.close());

  it('requires a session', () =>
    request(w.app.getHttpServer()).get('/achievements/mine').expect(401));

  it('logs an entry as self-reported, even when it names an institution', async () => {
    const a = await w.log('layla', {
      institutionId: w.org.aub,
      proofUrl: 'https://doi.org/10.1/x',
    });
    expect(a).toMatchObject({
      status: 'SELF_REPORTED',
      submittedAt: null,
      institution: { id: w.org.aub, shortName: 'AUB' },
      unit: null,
      owner: { name: 'layla' },
    });
  });

  it('refuses a unit of another institution, and an unlisted institution', async () => {
    await w
      .as('layla')
      .post('/achievements', {
        ...w.entry,
        institutionId: w.org.aub,
        unitId: w.org.lauUnit,
      })
      .expect(400);
    const pending = await w.organization('PENDINGU', 'PENDING');
    await w
      .as('layla')
      .post('/achievements', { ...w.entry, institutionId: pending })
      .expect(400);
  });

  it('lists only their own entries', async () => {
    await w.log('layla');
    await w.log('omar');
    const mine = (await w.as('layla').get('/achievements/mine').expect(200))
      .body as AchievementListResponse;
    const owners = new Set(mine.achievements.map((a) => a.owner.name));
    expect([...owners]).toEqual(['layla']);
  });

  it("cannot delete another researcher's entry (404, nothing leaks)", async () => {
    const a = await w.log('omar', { institutionId: w.org.aub });
    await w.as('layla').delete(`/achievements/${a.id}`).expect(404);
  });

  it('deletes their own entry', async () => {
    const a = await w.log('layla', { institutionId: w.org.aub });
    await w.as('layla').delete(`/achievements/${a.id}`).expect(204);
    expect(
      await w.prisma.achievement.findUnique({ where: { id: a.id } }),
    ).toBeNull();
  });
});
