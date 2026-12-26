import { WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { DiscoveryService } from '@nestjs/core';
import type { Worker } from 'bullmq';

/**
 * On shutdown, stops every BullMQ worker and waits for its running jobs, in
 * the first step (onModuleDestroy). Connections close in the last one
 * (onApplicationShutdown), after the jobs and the open requests: a save cut
 * off in between fails its job, and the retry pays for its model call again
 * (task-96). The wait has no limit of its own; the platform's stop timeout
 * ends it (stop_grace_period in docker-compose.yml), and BullMQ then gives the
 * cut-off job to another worker.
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
    await Promise.all(workers.map((worker) => worker.close()));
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
