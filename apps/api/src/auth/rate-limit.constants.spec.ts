import { validateEnv } from '../config/env';
import { DEFAULT_API_RATE_LIMITS, apiRateLimits } from './rate-limit.constants';

describe('apiRateLimits', () => {
  it('keeps the defaults when no raise is set', () => {
    expect(apiRateLimits(undefined)).toBe(DEFAULT_API_RATE_LIMITS);
  });

  it('raises only the per-IP limit for a test run', () => {
    expect(apiRateLimits(100_000)).toEqual({
      perIp: { limit: 100_000, windowSeconds: 60 },
      perUser: DEFAULT_API_RATE_LIMITS.perUser,
    });
  });
});

describe('API_RATE_LIMIT_PER_IP in the environment', () => {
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

  it('is refused in production', () => {
    expect(() => validateEnv(production)).not.toThrow();
    expect(() =>
      validateEnv({ ...production, API_RATE_LIMIT_PER_IP: '100000' }),
    ).toThrow(/API_RATE_LIMIT_PER_IP is for test runs/);
  });

  it('is read as a number elsewhere', () => {
    const env = validateEnv({
      ...production,
      NODE_ENV: 'test',
      API_RATE_LIMIT_PER_IP: '100000',
    });
    expect(env.API_RATE_LIMIT_PER_IP).toBe(100_000);
  });
});
