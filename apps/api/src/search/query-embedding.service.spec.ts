import { Logger } from '@nestjs/common';
import type { AiService } from '../ai/ai.service';
import type { RateLimitService } from '../auth/rate-limit.service';
import { TooManyRequestsException } from '../common/exceptions';
import type { PrismaService } from '../database/prisma.service';
import { QueryEmbeddingService, normalize } from './query-embedding.service';
import { QUERY_VECTOR_TIMEOUT_MS } from './search.constants';

describe('QueryEmbeddingService', () => {
  const embed = jest.fn();
  const consume = jest.fn();
  const $queryRaw = jest.fn();
  const $executeRaw = jest.fn();
  const service = new QueryEmbeddingService(
    { $queryRaw, $executeRaw } as unknown as PrismaService,
    { embed, embeddingModel: 'm' } as unknown as AiService,
    { consume } as unknown as RateLimitService,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    $queryRaw.mockResolvedValue([]);
    $executeRaw.mockResolvedValue(1);
    embed.mockResolvedValue([[1, 2]]);
  });

  it('a cached text needs no AI call and does not count for the limit', async () => {
    $queryRaw.mockResolvedValue([{ embedding: '[3,4]', old: false }]);
    await expect(service.vectorOf('me', 'x')).resolves.toEqual([3, 4]);
    expect(embed).not.toHaveBeenCalled();
    expect(consume).not.toHaveBeenCalled();
    expect($executeRaw).not.toHaveBeenCalled(); // a hit is only a read
  });

  it('goes on without a vector past the limit, or when the AI fails', async () => {
    consume.mockRejectedValueOnce(new TooManyRequestsException('slow down', 1));
    await expect(service.vectorOf('me', 'x')).resolves.toBeNull();
    expect(embed).not.toHaveBeenCalled();

    embed.mockRejectedValueOnce(new Error('down'));
    await expect(service.vectorOf('me', 'x')).resolves.toBeNull();
  });

  it('does not wait for a cache or a rate limiter that hangs', async () => {
    jest.useFakeTimers();
    const never = new Promise(() => undefined);
    for (const step of [$queryRaw, consume]) {
      step.mockReturnValueOnce(never);
      const vector = service.vectorOf('me', 'x');
      await jest.advanceTimersByTimeAsync(QUERY_VECTOR_TIMEOUT_MS);
      await expect(vector).resolves.toBeNull();
    }
    expect(embed).not.toHaveBeenCalled(); // the limiter is not skipped
    jest.useRealTimers();
  });

  it('does not wait for a slow AI, but keeps its answer for the next search', async () => {
    jest.useFakeTimers();
    let answer!: (vectors: number[][]) => void;
    embed.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const vector = service.vectorOf('me', 'x');
    await jest.advanceTimersByTimeAsync(QUERY_VECTOR_TIMEOUT_MS);
    await expect(vector).resolves.toBeNull();
    expect($executeRaw).not.toHaveBeenCalled();

    answer([[1, 2]]);
    await jest.advanceTimersByTimeAsync(0);
    expect($executeRaw).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });
});

it('gives one key to the same words written differently', () => {
  expect(normalize('  Machine\n LEARNING ')).toBe('machine learning');
  expect(normalize('ﬁne')).toBe('fine');
});
