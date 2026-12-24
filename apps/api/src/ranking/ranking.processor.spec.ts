import type { Job, Queue } from 'bullmq';
import type { InstitutionRankingService } from './institution-ranking.service';
import { RANKING_JOBS } from './ranking.constants';
import { RankingModule } from './ranking.module';
import { RankingProcessor } from './ranking.processor';
import type { RankingService } from './ranking.service';

describe('RankingProcessor', () => {
  const clubs = { recompute: jest.fn() };
  const institutions = { recompute: jest.fn() };
  const processor = new RankingProcessor(
    clubs as unknown as RankingService,
    institutions as unknown as InstitutionRankingService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('recounts only the institutions for their job', async () => {
    institutions.recompute.mockResolvedValue(2);

    await processor.process({
      name: RANKING_JOBS.RECOMPUTE_INSTITUTIONS,
    } as Job);

    expect(institutions.recompute).toHaveBeenCalledTimes(1);
    expect(clubs.recompute).not.toHaveBeenCalled();
  });
});

describe('RankingModule', () => {
  const queue = { upsertJobScheduler: jest.fn(), add: jest.fn() };
  const institutions = { isEmpty: jest.fn() };
  const module = new RankingModule(
    queue as unknown as Queue,
    institutions as unknown as InstitutionRankingService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('schedules the institution ranking at 03:00 Beirut time', async () => {
    institutions.isEmpty.mockResolvedValue(false);

    await module.onApplicationBootstrap();

    expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
      'institution-ranking-nightly',
      { pattern: '0 3 * * *', tz: 'Asia/Beirut' },
      { name: RANKING_JOBS.RECOMPUTE_INSTITUTIONS },
    );
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('also counts at once when there is no leaderboard yet', async () => {
    institutions.isEmpty.mockResolvedValue(true);

    await module.onApplicationBootstrap();

    expect(queue.add).toHaveBeenCalledWith(
      RANKING_JOBS.RECOMPUTE_INSTITUTIONS,
      {},
      expect.objectContaining({ jobId: 'institution-ranking-initial' }),
    );
  });
});
