import { Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { DEDUPE_KEEP_SECONDS, MailService } from './mail.service';
import { MAIL_JOBS } from './mail.constants';
import type { MailJob } from './mail.types';

describe('MailService', () => {
  const queue = { add: jest.fn() };
  let service: MailService;
  let logError: jest.SpyInstance;
  const job: MailJob = {
    template: 'magic-link',
    to: 'a@example.com',
    props: { magicLink: 'http://x/auth/verify?token=secret-token' },
  };

  beforeEach(() => {
    jest.resetAllMocks();
    logError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    service = new MailService(queue as unknown as Queue);
  });

  it('adds the job to the queue', async () => {
    queue.add.mockResolvedValue(undefined);

    await service.enqueue(job);

    expect(queue.add).toHaveBeenCalledWith(MAIL_JOBS.SEND_EMAIL, job);
  });

  it('gives a job with a dedupe id that id, and keeps it once done so a copy is refused', async () => {
    queue.add.mockResolvedValue(undefined);

    await service.enqueue(job, { dedupeId: 'club-updates-mail-u1-2026-12-25' });

    expect(queue.add).toHaveBeenCalledWith(MAIL_JOBS.SEND_EMAIL, job, {
      jobId: 'club-updates-mail-u1-2026-12-25',
      removeOnComplete: { age: DEDUPE_KEEP_SECONDS },
    });
  });

  it('logs and carries on when the queue is down', async () => {
    queue.add.mockRejectedValue(new Error('redis down'));

    await expect(service.enqueue(job)).resolves.toBeUndefined();

    expect(logError).toHaveBeenCalledTimes(1);
    const line = String((logError.mock.calls as unknown[][])[0]?.[0]);
    expect(line).toContain('magic-link');
    expect(line).not.toContain('secret-token');
  });

  it('rethrows when the email is the operation', async () => {
    queue.add.mockRejectedValue(new Error('redis down'));

    await expect(service.enqueue(job, { required: true })).rejects.toThrow(
      'redis down',
    );
  });

  it('gives up when the queue does not answer', async () => {
    jest.useFakeTimers();
    try {
      queue.add.mockReturnValue(new Promise(() => undefined));

      const result = service.enqueue(job);
      await jest.advanceTimersByTimeAsync(5_000);

      await expect(result).resolves.toBeUndefined();
      expect(logError).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});
