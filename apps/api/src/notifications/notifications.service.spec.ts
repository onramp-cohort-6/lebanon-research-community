import { Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import type { PrismaService } from '../database/prisma.service';
import { NotificationsService } from './notifications.service';

describe('NotificationsService', () => {
  const queue = { add: jest.fn() };
  const queryRaw = jest.fn();
  let service: NotificationsService;
  let logError: jest.SpyInstance;
  const input = {
    userId: '01890a5d-ac96-774b-bcce-b302099a8058',
    workspaceId: null,
    kind: 'CONNECTION_REQUEST' as const,
    text: 'Layla asked to connect with you',
    href: '/connections',
    key: 'k',
    email: true,
  };

  beforeEach(() => {
    jest.resetAllMocks();
    logError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    service = new NotificationsService(
      {} as unknown as PrismaService,
      queue as unknown as Queue,
    );
  });

  describe('create', () => {
    it('returns the id app.notify gives', async () => {
      queryRaw.mockResolvedValue([{ id: 'n-1' }]);

      await expect(
        service.create({ $queryRaw: queryRaw }, input),
      ).resolves.toBe('n-1');
      expect(queue.add).not.toHaveBeenCalled();
    });

    it('returns null when the key already existed', async () => {
      queryRaw.mockResolvedValue([{ id: null }]);

      await expect(
        service.create({ $queryRaw: queryRaw }, input),
      ).resolves.toBeNull();
    });

    it('cuts a text longer than the database allows', async () => {
      queryRaw.mockResolvedValue([{ id: 'n-1' }]);

      await service.create(
        { $queryRaw: queryRaw },
        { ...input, text: 'x'.repeat(400) },
      );

      const values = (queryRaw.mock.calls as unknown[][])[0]?.slice(1) ?? [];
      const text = values.find(
        (v) => typeof v === 'string' && v.startsWith('xxx'),
      ) as string;
      expect(text).toHaveLength(300);
    });
  });

  describe('dispatch', () => {
    it('queues one job per new notification, skipping the existing ones', async () => {
      queue.add.mockResolvedValue(undefined);

      await service.dispatch(['n-1', null, 'n-2'], 'w-1');

      expect(queue.add).toHaveBeenCalledTimes(2);
      expect(queue.add).toHaveBeenCalledWith(
        'email',
        { notificationId: 'n-1', workspaceId: 'w-1' },
        { jobId: 'notification-email-n-1' },
      );
    });

    it('logs and carries on when the queue is down', async () => {
      queue.add.mockRejectedValue(new Error('redis down'));

      await expect(service.dispatch(['n-1'], null)).resolves.toBeUndefined();

      expect(logError).toHaveBeenCalledTimes(1);
    });
  });
});
