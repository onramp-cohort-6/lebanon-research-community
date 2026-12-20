import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { MailProcessor } from './mail.processor';
import { MAIL_JOBS } from './mail.constants';
import type { MailTransport } from './mail.transport';
import type { MailJob } from './mail.types';
import { renderEmail } from '@repo/emails';
import { UnsubscribeLinks } from './unsubscribe-links';
import type { PrismaService } from '../database/prisma.service';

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

  beforeAll(() => {
    process.env.APP_URL = 'http://localhost:3000';
    process.env.API_URL = 'http://localhost:3001';
  });

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    processor = new MailProcessor(
      transport as unknown as MailTransport,
      new UnsubscribeLinks(),
      {} as PrismaService,
    );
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

  it('still delivers a sign-in job queued before the upgrade, with its old name and payload', async () => {
    transport.send.mockResolvedValue(undefined);

    await processor.process({
      id: '8',
      name: 'send-magic-link',
      data: {
        email: 'old@example.com',
        magicLink: 'http://x/auth/verify?token=old',
        isNewAccount: false,
      },
    } as unknown as Job<MailJob>);

    expect(renderEmail).toHaveBeenCalledWith(
      'magic-link',
      {
        magicLink: 'http://x/auth/verify?token=old',
        userName: undefined,
        isNewAccount: false,
      },
      undefined,
    );
    expect(transport.send).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'old@example.com' }),
    );
  });

  it('sends no unsubscribe headers or footer without a category', async () => {
    transport.send.mockResolvedValue(undefined);

    await processor.process(job());

    expect(renderEmail).toHaveBeenCalledWith(
      'magic-link',
      data.props,
      undefined,
    );
    const sent = (
      transport.send.mock.calls as [{ headers?: unknown }][]
    )[0]?.[0];
    expect(sent?.headers).toBeUndefined();
  });

  it('adds the one-click headers and the footer for a consented email', async () => {
    transport.send.mockResolvedValue(undefined);
    const userId = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';

    await processor.process(
      job({
        data: { ...data, unsubscribe: { userId, category: 'CLUB_UPDATES' } },
      }),
    );

    const sent = (
      transport.send.mock.calls as [{ headers: Record<string, string> }][]
    )[0]?.[0];
    expect(sent?.headers['List-Unsubscribe']).toMatch(
      /^<http:\/\/localhost:3001\/email\/unsubscribe\?token=[\w%.-]+>$/,
    );
    expect(sent?.headers['List-Unsubscribe-Post']).toBe(
      'List-Unsubscribe=One-Click',
    );
    expect(renderEmail).toHaveBeenCalledWith('magic-link', data.props, {
      unsubscribe: {
        unsubscribeUrl: expect.stringContaining(
          `${process.env.APP_URL}/email/unsubscribe?token=`,
        ) as string,
        settingsUrl: `${process.env.APP_URL}/settings`,
        categoryLabel: 'club updates',
      },
    });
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
