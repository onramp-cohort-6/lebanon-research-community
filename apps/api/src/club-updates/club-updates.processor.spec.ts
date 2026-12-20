import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { ClubUpdatesProcessor, scheduledAt } from './club-updates.processor';
import type { ClubUpdatesService } from './club-updates.service';

describe('ClubUpdatesProcessor', () => {
  // The scheduler made the Dec 25 run on Dec 24 at 08:00, when Dec 24's started
  const createdAt = Date.parse('2026-12-24T06:00:00Z');
  const dueAt = Date.parse('2026-12-25T06:00:00Z');

  it('plans the run for the time it was due, not when its job was created', async () => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    const updates = { plan: jest.fn().mockResolvedValue(3) };
    const processor = new ClubUpdatesProcessor(
      updates as unknown as ClubUpdatesService,
    );

    await processor.process({
      name: 'plan',
      timestamp: createdAt,
      opts: { prevMillis: dueAt },
    } as unknown as Job);

    expect(updates.plan).toHaveBeenCalledWith(new Date(dueAt));
  });

  it('falls back to the creation time for a job made by hand', () => {
    expect(scheduledAt({ timestamp: createdAt, opts: {} })).toEqual(
      new Date(createdAt),
    );
  });
});
