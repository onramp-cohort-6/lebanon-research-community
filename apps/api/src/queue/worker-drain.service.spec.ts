import { WorkerHost } from '@nestjs/bullmq';
import type { DiscoveryService } from '@nestjs/core';
import { DRAIN_TIMEOUT_MS, WorkerDrainService } from './worker-drain.service';

class FakeHost extends WorkerHost {
  constructor(private readonly close: () => Promise<void>) {
    super();
  }
  override get worker() {
    return { close: this.close } as never;
  }
  process = () => Promise.resolve();
}

const drainOf = (...closes: (() => Promise<void>)[]) =>
  new WorkerDrainService({
    getProviders: () => closes.map((c) => ({ instance: new FakeHost(c) })),
  } as unknown as DiscoveryService);

describe('WorkerDrainService', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('waits for a running job, and leaves no timer behind', async () => {
    let finish!: () => void;
    const job = new Promise<void>((resolve) => (finish = resolve));
    let done = false;
    const drain = drainOf(() => job)
      .onModuleDestroy()
      .then(() => (done = true));

    await jest.advanceTimersByTimeAsync(DRAIN_TIMEOUT_MS - 1);
    expect(done).toBe(false);
    finish();
    await drain;
    expect(jest.getTimerCount()).toBe(0);
  });

  it('goes on without a job that never ends, after closing every worker', async () => {
    const quick = jest.fn(() => Promise.resolve());
    const drain = drainOf(
      () => new Promise(() => undefined),
      quick,
    ).onModuleDestroy();

    await jest.advanceTimersByTimeAsync(DRAIN_TIMEOUT_MS);
    await expect(drain).resolves.toBeUndefined();
    expect(quick).toHaveBeenCalledTimes(1);
  });
});
