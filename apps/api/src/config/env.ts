import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    DATABASE_URL: z.string().min(1),
    REDIS_URL: z.string().min(1),
    APP_URL: z.url(),
    // The API's public address, for links in emails that the browser or a mail
    // provider calls directly (unsubscribe, task-77)
    API_URL: z.url().default('http://localhost:3001'),
    // Signs unsubscribe links. Rotating it invalidates every link already sent.
    // Unset outside production: a fixed development value is used.
    EMAIL_LINK_SECRET: z.string().min(32).optional(),
    // SMTP server for every email: Mailpit locally, your provider in production
    SMTP_URL: z
      .string()
      .regex(/^smtps?:\/\//)
      .optional(),
    MAIL_FROM: z.email().optional(),
    // S3-compatible object storage: RustFS locally, Cloudflare R2 in production
    S3_BUCKET: z.string().min(3),
    S3_ACCESS_KEY_ID: z.string().min(1),
    S3_SECRET_ACCESS_KEY: z.string().min(1),
    S3_REGION: z.string().min(1).default('auto'), // R2: auto; local storage: us-east-1
    S3_ENDPOINT: z.url().optional(), // unset = AWS S3
    // Host the browser uses for signed links when it differs from S3_ENDPOINT
    // (in Docker the API reaches storage:9000, the browser localhost:9000)
    S3_PUBLIC_ENDPOINT: z.url().optional(),
    S3_FORCE_PATH_STYLE: z.enum(['true', 'false']).default('false'),
    // Google Gemini (task-7). Unset outside production: the API runs on the fake
    // AI provider, so a laptop or CI needs no key. Tests use the fake one even
    // with a key (ai.module.ts), so no test calls Gemini.
    GEMINI_API_KEY: z.string().optional(), // empty counts as unset
    // Meilisearch, for public search (task-111). Unset: PostgreSQL answers alone.
    // In production, a key limited to our indexes (docs/search-plan.md), never
    // the master key.
    MEILI_URL: z.union([z.url(), z.literal('')]).optional(),
    MEILI_API_KEY: z.string().optional(),
    // Proxies in front of the API that set X-Forwarded-For (task-51): 0 on a
    // laptop, 1 behind one load balancer or Cloudflare. Wrong in production
    // means every user shares one rate limit (too low) or anyone can fake
    // their IP (too high).
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
    // Test runs only: every e2e file calls the API from one address, so a
    // full run can pass the API-wide limit per IP. CI raises it here; the
    // limit's own tests override it. Refused in production.
    API_RATE_LIMIT_PER_IP: z.coerce.number().int().positive().optional(),
  })
  .refine(
    (env) => env.NODE_ENV !== 'production' || Boolean(env.GEMINI_API_KEY),
    {
      path: ['GEMINI_API_KEY'],
      message: 'GEMINI_API_KEY is required in production',
    },
  )
  .refine((env) => env.NODE_ENV !== 'production' || Boolean(env.SMTP_URL), {
    path: ['SMTP_URL'],
    message: 'SMTP_URL is required in production',
  })
  .refine(
    (env) => env.NODE_ENV !== 'production' || Boolean(env.EMAIL_LINK_SECRET),
    {
      path: ['EMAIL_LINK_SECRET'],
      message: 'EMAIL_LINK_SECRET is required in production',
    },
  )
  .refine(
    (env) =>
      env.NODE_ENV !== 'production' || env.API_RATE_LIMIT_PER_IP === undefined,
    {
      path: ['API_RATE_LIMIT_PER_IP'],
      message:
        'API_RATE_LIMIT_PER_IP is for test runs and must not be set in production',
    },
  )
  .refine(
    (env) =>
      env.NODE_ENV !== 'production' ||
      !env.EMAIL_LINK_SECRET ||
      !isDevelopmentSecret(env.EMAIL_LINK_SECRET),
    {
      path: ['EMAIL_LINK_SECRET'],
      message:
        'EMAIL_LINK_SECRET is the public development value: set a secret of your own in production',
    },
  )
  .refine((env) => !env.MEILI_URL || Boolean(env.MEILI_API_KEY), {
    path: ['MEILI_API_KEY'],
    message: 'MEILI_API_KEY is required with MEILI_URL',
  })
  .refine((env) => env.NODE_ENV !== 'production' || !isLocalUrl(env.API_URL), {
    path: ['API_URL'],
    message:
      'API_URL must be the public address of the API in production: unsubscribe links in emails call it',
  });

/**
 * Fails fast at startup when the environment is misconfigured, instead of
 * surfacing later as a confusing database or Redis connection error.
 */
/** True for an address only this machine can reach. */
function isLocalUrl(url: string): boolean {
  const host = new URL(url).hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

/** The public development secrets in .env.example and docker-compose.yml. */
function isDevelopmentSecret(secret: string): boolean {
  return /change-me/i.test(secret);
}

export function validateEnv(config: Record<string, unknown>) {
  const result = envSchema.safeParse(config);

  if (!result.success) {
    throw new Error(
      `Invalid environment variables:\n${z.prettifyError(result.error)}\n\nDid you copy apps/api/.env.example to apps/api/.env?`,
    );
  }

  return { ...config, ...result.data };
}
