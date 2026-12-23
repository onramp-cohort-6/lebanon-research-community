import { ApiError } from '@google/genai';
import { validateEnv } from '../config/env';
import { chooseAiProvider } from './ai.module';
import { AiProviderError } from './ai-provider';
import {
  GEMINI_TIMEOUT_MS,
  geminiClientOptions,
  toProviderError,
} from './gemini.provider';

const base = {
  DATABASE_URL: 'postgresql://localhost/test',
  REDIS_URL: 'redis://localhost',
  APP_URL: 'http://localhost:3000',
  S3_BUCKET: 'bucket',
  S3_ACCESS_KEY_ID: 'id',
  S3_SECRET_ACCESS_KEY: 'secret',
};

describe('the Gemini key (env.ts)', () => {
  it('is required in production', () => {
    expect(() => validateEnv({ ...base, NODE_ENV: 'production' })).toThrow(
      'GEMINI_API_KEY is required in production',
    );
    expect(() =>
      validateEnv({ ...base, NODE_ENV: 'production', GEMINI_API_KEY: '' }),
    ).toThrow('GEMINI_API_KEY');
  });

  it('is optional on a laptop and in CI', () => {
    expect(() =>
      validateEnv({ ...base, NODE_ENV: 'development' }),
    ).not.toThrow();
    expect(() =>
      validateEnv({ ...base, NODE_ENV: 'test', GEMINI_API_KEY: '' }),
    ).not.toThrow();
  });
});

describe('chooseAiProvider', () => {
  it('uses the fake when there is no key', () => {
    expect(chooseAiProvider(undefined).name).toBe('fake');
    expect(chooseAiProvider('').name).toBe('fake');
  });

  it('uses Gemini when a key is set (no call is made)', () => {
    expect(chooseAiProvider('test-key').name).toBe('gemini');
    expect(chooseAiProvider('test-key', 'development').name).toBe('gemini');
    expect(chooseAiProvider('test-key', 'production').name).toBe('gemini');
  });

  it('uses the fake in tests even when a key is set', () => {
    expect(chooseAiProvider('test-key', 'test').name).toBe('fake');
  });
});

describe('toProviderError', () => {
  it('sorts a 429 into RATE_LIMITED and anything else into ERROR', () => {
    expect(
      toProviderError('chat', new ApiError({ message: 'quota', status: 429 }))
        .status,
    ).toBe('RATE_LIMITED');
    expect(
      toProviderError('chat', new ApiError({ message: 'bad', status: 500 }))
        .status,
    ).toBe('ERROR');
    expect(toProviderError('chat', new Error('socket hang up')).status).toBe(
      'ERROR',
    );
  });

  it('keeps a status already sorted', () => {
    const refused = new AiProviderError('REFUSED', 'blocked');
    expect(toProviderError('chat', refused)).toBe(refused);
  });
});

describe('geminiClientOptions', () => {
  it('sets a timeout and retries before the answer starts', () => {
    const options = geminiClientOptions('test-key');
    expect(options.httpOptions?.timeout).toBe(GEMINI_TIMEOUT_MS);
    expect(options.httpOptions?.retryOptions).toMatchObject({
      attempts: 3,
      jitter: 1,
    });
  });
});
