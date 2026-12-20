import { Logger } from '@nestjs/common';
import type { PrismaService } from '../database/prisma.service';
import type { EmailPreferencesService } from '../email-preferences/email-preferences.service';
import type { MailService } from '../mail/mail.service';
import { NotificationsProcessor } from './notifications.processor';
import type { NotificationsService } from './notifications.service';

describe('NotificationsProcessor', () => {
  const queryRaw = jest.fn();
  const executeRaw = jest.fn();
  const allows = jest.fn();
  const enqueue = jest.fn();
  const dispatch = jest.fn();
  let processor: NotificationsProcessor;
  const row = {
    user_id: 'u-1',
    workspace_id: 'w-1',
    kind: 'JOIN_APPROVED',
    text: 'Your request to join Readers was approved',
    href: '/clubs/readers',
    email: 'layla@example.com',
    name: 'Layla',
    still_member: true,
  };

  /** The status the processor closed the row with, if it did. */
  const closedAs = () =>
    (executeRaw.mock.calls as unknown[][])[0]?.slice(1) as string[] | undefined;

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    process.env.APP_URL = 'http://localhost:3000';
    processor = new NotificationsProcessor(
      {
        $queryRaw: queryRaw,
        $executeRaw: executeRaw,
      } as unknown as PrismaService,
      { allows } as unknown as EmailPreferencesService,
      { enqueue } as unknown as MailService,
      { dispatch } as unknown as NotificationsService,
    );
  });

  it('does nothing when the email is no longer PENDING', async () => {
    queryRaw.mockResolvedValue([]);

    await processor.sendEmail('n-1');

    expect(enqueue).not.toHaveBeenCalled();
    expect(executeRaw).not.toHaveBeenCalled();
  });

  it('skips without consent', async () => {
    queryRaw.mockResolvedValue([row]);
    allows.mockResolvedValue(false);

    await processor.sendEmail('n-1');

    expect(allows).toHaveBeenCalledWith('u-1', 'NOTIFICATIONS');
    expect(enqueue).not.toHaveBeenCalled();
    expect(closedAs()).toContain('SKIPPED');
  });

  it('skips when the person has left the club', async () => {
    queryRaw.mockResolvedValue([{ ...row, still_member: false }]);
    allows.mockResolvedValue(true);

    await processor.sendEmail('n-1');

    expect(enqueue).not.toHaveBeenCalled();
    expect(closedAs()).toContain('SKIPPED');
  });

  it('sends with consent, with the unsubscribe category, and marks it SENT', async () => {
    queryRaw.mockResolvedValue([row]);
    allows.mockResolvedValue(true);
    enqueue.mockResolvedValue(undefined);

    await processor.sendEmail('n-1');

    expect(enqueue).toHaveBeenCalledWith(
      {
        template: 'notification',
        to: 'layla@example.com',
        props: {
          name: 'Layla',
          text: row.text,
          url: 'http://localhost:3000/clubs/readers',
        },
        unsubscribe: { userId: 'u-1', category: 'NOTIFICATIONS' },
      },
      { required: true, jobId: 'notification-n-1' },
    );
    expect(closedAs()).toContain('SENT');
  });

  it('rethrows when the mail cannot be queued, leaving the row PENDING', async () => {
    queryRaw.mockResolvedValue([row]);
    allows.mockResolvedValue(true);
    enqueue.mockRejectedValue(new Error('redis down'));

    await expect(processor.sendEmail('n-1')).rejects.toThrow('redis down');

    expect(executeRaw).not.toHaveBeenCalled();
  });

  it('the sweeper queues each pending email again', async () => {
    queryRaw.mockResolvedValue([
      { id: 'n-1', workspace_id: 'w-1' },
      { id: 'n-2', workspace_id: null },
    ]);

    await processor.sweep();

    expect(dispatch).toHaveBeenCalledWith(['n-1'], 'w-1');
    expect(dispatch).toHaveBeenCalledWith(['n-2'], null);
  });
});
