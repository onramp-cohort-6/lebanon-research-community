import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { MailProcessor } from './mail.processor';
import { MAIL_JOBS } from './mail.constants';
import type { MailTransport } from './mail.transport';
import type { MailJob } from './mail.types';

// Rendering is tested in packages/emails; React's server renderer cannot load
// inside Jest's sandbox
jest.mock('@repo/emails', () => ({
  renderEmail: jest.fn((template: string, props: { magicLink: string }) =>
    Promise.resolve({
      subject: `subject for ${template}`,
      html: `<p>${props.magicLink}</p>`,
      text: props.magicLink,
    }),
  ),
}));

describe('MailProcessor', () => {
  const transport = { send: jest.fn() };
  let processor: MailProcessor;
  const data: MailJob = {
    template: 'magic-link',
    to: 'a@example.com',
    props: { magicLink: 'http://x/auth/verify?token=abc', isNewAccount: true },
  };
  const job = (extra: Partial<Job<MailJob>> = {}) =>
    ({
      id: '7',
      name: MAIL_JOBS.SEND_EMAIL,
      data,
      attemptsMade: 1,
      opts: { attempts: 5 },
      ...extra,
    }) as Job<MailJob>;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    processor = new MailProcessor(transport as unknown as MailTransport);
  });

  it('renders the email and sends it', async () => {
    transport.send.mockResolvedValue(undefined);

    await processor.process(job());

    expect(transport.send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'a@example.com',
        subject: 'subject for magic-link',
        html: expect.stringContaining('token=abc') as string,
        text: expect.stringContaining('token=abc') as string,
      }),
    );
  });

  it('lets a transport error through so the queue retries', async () => {
    transport.send.mockRejectedValue(new Error('smtp down'));

    await expect(processor.process(job())).rejects.toThrow('smtp down');
  });

  it('raises the alert line only when the retries run out', () => {
    const logError = jest.spyOn(Logger.prototype, 'error').mockImplementation();

    processor.onFailed(job({ attemptsMade: 2 }), new Error('smtp down'));
    expect(logError).not.toHaveBeenCalled();

    processor.onFailed(job({ attemptsMade: 5 }), new Error('smtp down'));
    expect(logError).toHaveBeenCalledWith(
      'mail job 7 (magic-link) failed for good: smtp down',
    );
  });
});
