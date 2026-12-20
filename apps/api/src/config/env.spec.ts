import { validateEnv } from './env';

describe('validateEnv in production', () => {
  // Placeholder values: only their shape is checked
  const production = {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://db/app',
    REDIS_URL: 'redis://cache:6379',
    APP_URL: 'https://app.example.com',
    API_URL: 'https://api.example.com',
    EMAIL_LINK_SECRET: 'a-real-production-secret-0123456789abcdef',
    SMTP_URL: 'smtps://mail.example.com:465',
    GEMINI_API_KEY: 'placeholder',
    S3_BUCKET: 'bucket',
    S3_ACCESS_KEY_ID: 'placeholder',
    S3_SECRET_ACCESS_KEY: 'placeholder',
  };

  it('accepts a complete production setup', () => {
    expect(() => validateEnv(production)).not.toThrow();
  });

  it('refuses a localhost API_URL, or none (it defaults to localhost)', () => {
    expect(() =>
      validateEnv({ ...production, API_URL: 'http://localhost:3001' }),
    ).toThrow(/API_URL must be the public address/);
    const { API_URL: _unused, ...withoutApiUrl } = production;
    expect(() => validateEnv(withoutApiUrl)).toThrow(/API_URL/);
  });

  it('refuses the public development EMAIL_LINK_SECRET', () => {
    expect(() =>
      validateEnv({
        ...production,
        EMAIL_LINK_SECRET: 'dev-only-email-link-secret-change-me-0123456789',
      }),
    ).toThrow(/public development value/);
  });

  it('lets development keep both', () => {
    expect(() =>
      validateEnv({
        ...production,
        NODE_ENV: 'development',
        API_URL: 'http://localhost:3001',
        EMAIL_LINK_SECRET: 'dev-only-email-link-secret-change-me-0123456789',
      }),
    ).not.toThrow();
  });
});
