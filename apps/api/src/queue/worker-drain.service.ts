import { WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { DiscoveryService } from '@nestjs/core';
import type { Worker } from 'bullmq';

/**
 * How long shutdown waits for running jobs. The open requests finish after
 * them, so this stays well under the platform's stop timeout
 * (stop_grace_period in docker-compose.yml, 30 s).
 */
export const DRAIN_TIMEOUT_MS = 20_000;

/**
 * On shutdown, stops every BullMQ worker and waits for its running jobs, in
 * the first step (onModuleDestroy). Connections close in the last one
 * (onApplicationShutdown), after the jobs and the open requests: a save cut
 * off in between fails its job, and the retry pays for its model call again
 * (task-96). A job that outlasts DRAIN_TIMEOUT_MS no longer holds up the
 * requests; if the process ends before the job does, BullMQ gives it to
 * another worker.
 */
@Injectable()
export class WorkerDrainService implements OnModuleDestroy {
  private readonly logger = new Logger(WorkerDrainService.name);

  constructor(private readonly discovery: DiscoveryService) {}

  async onModuleDestroy() {
    const started = Date.now();
    const workers = this.discovery
      .getProviders()
      .map(({ instance }) => instance as unknown)
      .filter(isWorkerHost)
      .flatMap((host) => workerOf(host) ?? []);
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<'timeout'>((resolve) => {
      timer = setTimeout(() => resolve('timeout'), DRAIN_TIMEOUT_MS);
    });
    const drained = Promise.all(workers.map((worker) => worker.close()));
    try {
      if ((await Promise.race([drained, timeout])) === 'timeout') {
        this.logger.warn(
          `Jobs still running after ${DRAIN_TIMEOUT_MS} ms: shutdown goes on without them`,
        );
        return;
      }
    } finally {
      clearTimeout(timer);
    }
    this.logger.log(
      `${workers.length} workers finished their jobs in ${Date.now() - started} ms`,
    );
  }
}

const isWorkerHost = (instance: unknown): instance is WorkerHost<Worker> =>
  instance instanceof WorkerHost;

/** Its worker; none when the app closes before it finished starting. */
function workerOf(host: WorkerHost<Worker>) {
  try {
    return host.worker;
  } catch {
    return undefined;
  }
}
