import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { AiProviderError } from '../ai/ai-provider';
import type { AiService } from '../ai/ai.service';
import type { PrismaService } from '../database/prisma.service';
import { PaperEmbeddingService } from './paper-embedding.service';

describe('PaperEmbeddingService', () => {
  const embed = jest.fn();
  const $queryRaw = jest.fn();
  const $executeRaw = jest.fn();
  const service = (nodeEnv = 'production', embeddingModel = 'real') =>
    new PaperEmbeddingService(
      { $queryRaw, $executeRaw } as unknown as PrismaService,
      { embed, embeddingModel } as unknown as AiService,
      { get: () => nodeEnv } as unknown as ConfigService,
    );
  const papers = ['a', 'b', 'c'].map((id) => ({ id, title: id, abstract: '' }));

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    $queryRaw.mockResolvedValueOnce(papers);
  });

  it('sends all waiting papers in one call', async () => {
    embed.mockResolvedValue([[1], [2], [3]]);
    await expect(service().embedPending()).resolves.toBe(3);
    expect(embed).toHaveBeenCalledTimes(1);
  });

  it('finds the one refused text, and embeds the others', async () => {
    embed.mockImplementation((_, texts: string[]) =>
      texts.includes('b')
        ? Promise.reject(new AiProviderError('REFUSED', 'no'))
        : Promise.resolve(texts.map(() => [1])),
    );
    await expect(service().embedPending()).resolves.toBe(2);
    expect($executeRaw).toHaveBeenCalledTimes(3); // the refused one is marked
  });

  it('waits for the next run at the AI limit, and reports other failures', async () => {
    embed.mockRejectedValueOnce(new AiProviderError('RATE_LIMITED', '429'));
    await expect(service().embedPending()).resolves.toBe(0);

    $queryRaw.mockResolvedValueOnce(papers);
    embed.mockRejectedValueOnce(new AiProviderError('ERROR', 'down'));
    await expect(service().embedPending()).rejects.toThrow('down');
    expect($executeRaw).not.toHaveBeenCalled();
  });

  it('never stores a fake vector outside the tests', async () => {
    await expect(service('development', 'fake').embedPending()).resolves.toBe(
      0,
    );
    expect(embed).not.toHaveBeenCalled();
  });
});
