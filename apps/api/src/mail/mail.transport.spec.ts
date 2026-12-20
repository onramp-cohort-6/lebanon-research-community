import { Logger } from '@nestjs/common';
import { createTransport } from 'nodemailer';
import { MailTransport, mustRequireTls } from './mail.transport';

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(() => ({ sendMail: jest.fn(), close: jest.fn() })),
}));

describe('MailTransport', () => {
  const savedNodeEnv = process.env.NODE_ENV;
  const savedSmtpUrl = process.env.SMTP_URL;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    process.env.SMTP_URL = 'smtp://mail.example.com:587';
  });

  afterEach(() => {
    process.env.NODE_ENV = savedNodeEnv;
    if (savedSmtpUrl === undefined) delete process.env.SMTP_URL;
    else process.env.SMTP_URL = savedSmtpUrl;
  });

  it('requires TLS only in production', () => {
    expect(mustRequireTls('production')).toBe(true);
    expect(mustRequireTls('development')).toBe(false);
    expect(mustRequireTls('test')).toBe(false);
    expect(mustRequireTls(undefined)).toBe(false);
  });

  it('refuses a plain-text connection in production', () => {
    process.env.NODE_ENV = 'production';
    new MailTransport();
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ requireTLS: true }),
    );
  });

  it('lets local Mailpit run without TLS', () => {
    process.env.NODE_ENV = 'development';
    new MailTransport();
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ requireTLS: false }),
    );
  });
});
