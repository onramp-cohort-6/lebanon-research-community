import request from 'supertest';
import type {
  AchievementListResponse,
  AchievementResponse,
} from '@repo/contracts';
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

  it('edits a self-reported entry, which stays self-reported', async () => {
    const a = await w.log('layla', { institutionId: w.org.aub });
    const edited = (
      await w
        .as('layla')
        .patch(`/achievements/${a.id}`, {
          ...w.entry,
          title: 'A better title',
          institutionId: w.org.aub,
          unitId: w.org.cs,
        })
        .expect(200)
    ).body as AchievementResponse;
    expect(edited).toMatchObject({
      title: 'A better title',
      status: 'SELF_REPORTED',
      unit: { id: w.org.cs, name: 'Computer Science' },
    });
  });

  it('asks, withdraws and asks again', async () => {
    const a = await w.log('layla', { institutionId: w.org.aub });
    const asked = (
      await w
        .as('layla')
        .post(`/achievements/${a.id}/request-verification`)
        .expect(200)
    ).body as AchievementResponse;
    expect(asked.status).toBe('PENDING');
    expect(asked.submittedAt).not.toBeNull();
    // Asking twice is a refused move
    await w
      .as('layla')
      .post(`/achievements/${a.id}/request-verification`)
      .expect(409);
    const back = (
      await w.as('layla').post(`/achievements/${a.id}/withdraw`).expect(200)
    ).body as AchievementResponse;
    expect(back).toMatchObject({ status: 'SELF_REPORTED', submittedAt: null });
    await w.as('layla').post(`/achievements/${a.id}/withdraw`).expect(409);
  });

  it('cannot ask without an institution', async () => {
    const a = await w.log('layla');
    await w
      .as('layla')
      .post(`/achievements/${a.id}/request-verification`)
      .expect(400);
  });

  it("cannot delete another researcher's entry (404, nothing leaks)", async () => {
    const a = await w.log('omar', { institutionId: w.org.aub });
    await w.as('layla').delete(`/achievements/${a.id}`).expect(404);
  });

  it("cannot edit, ask or withdraw on another researcher's entry (404)", async () => {
    const a = await w.log('omar', { institutionId: w.org.aub });
    await w.as('layla').patch(`/achievements/${a.id}`, w.entry).expect(404);
    await w
      .as('layla')
      .post(`/achievements/${a.id}/request-verification`)
      .expect(404);
    await w.as('layla').post(`/achievements/${a.id}/withdraw`).expect(404);
  });

  it('deletes their own entry', async () => {
    const a = await w.log('layla', { institutionId: w.org.aub });
    await w.as('layla').delete(`/achievements/${a.id}`).expect(204);
    expect(
      await w.prisma.achievement.findUnique({ where: { id: a.id } }),
    ).toBeNull();
  });

  it('deletes their own entry while it waits for verification', async () => {
    const a = await w.log('layla', { institutionId: w.org.aub });
    await w
      .as('layla')
      .post(`/achievements/${a.id}/request-verification`)
      .expect(200);
    await w.as('layla').delete(`/achievements/${a.id}`).expect(204);
  });
});
