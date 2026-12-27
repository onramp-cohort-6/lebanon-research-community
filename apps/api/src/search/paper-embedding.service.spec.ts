import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { AiProviderError } from '../ai/ai-provider';
import type { AiService } from '../ai/ai.service';
import type { PrismaService } from '../database/prisma.service';
import { PaperEmbeddingService } from './paper-embedding.service';

describe('PaperEmbeddingService', () => {
  const embed = jest.fn();
  const $queryRaw = jest.fn();
  const service = (nodeEnv = 'production', embeddingModel = 'real') =>
    new PaperEmbeddingService(
      { $queryRaw } as unknown as PrismaService,
      { embed, embeddingModel } as unknown as AiService,
      { get: () => nodeEnv } as unknown as ConfigService,
    );
  const papers = ['a', 'b', 'c'].map((id) => ({ id, title: id, abstract: '' }));

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    $queryRaw.mockResolvedValueOnce(papers); // what waits; then the updates
  });

  it('sends all waiting papers in one call', async () => {
    embed.mockResolvedValue([[1], [2], [3]]);
    $queryRaw.mockResolvedValueOnce(papers.map(() => ({ embedded: true })));
    await expect(service().embedPending()).resolves.toBe(3);
    expect(embed).toHaveBeenCalledTimes(1);
  });

  it('names the title, and repeats it when there is no abstract', async () => {
    $queryRaw.mockReset();
    $queryRaw
      .mockResolvedValueOnce([
        { id: 'a', title: 'Cedars', abstract: 'Old trees.' },
        { id: 'b', title: 'Rivers', abstract: '' },
      ])
      .mockResolvedValueOnce([]);
    embed.mockResolvedValue([[1], [2]]);
    await service().embedPending();
    expect(embed).toHaveBeenCalledWith(
      expect.anything(),
      ['title: Cedars | text: Old trees.', 'title: Rivers | text: Rivers'],
      'document',
    );
  });

  it('finds the one refused text, and embeds the others', async () => {
    embed.mockImplementation((_, texts: string[]) =>
      texts.some((text) => text.startsWith('title: b '))
        ? Promise.reject(new AiProviderError('REFUSED', 'no'))
        : Promise.resolve(texts.map(() => [1])),
    );
    for (const embedded of [true, false, true]) {
      $queryRaw.mockResolvedValueOnce([{ embedded }]);
    }
    await expect(service().embedPending()).resolves.toBe(2);
    expect($queryRaw).toHaveBeenCalledTimes(4); // the refused one is marked
  });

  it('does not count a paper whose text changed during the call', async () => {
    embed.mockResolvedValue([[1], [2], [3]]);
    $queryRaw.mockResolvedValueOnce([{ embedded: true }]);
    await expect(service().embedPending()).resolves.toBe(1);
  });

  it('waits for the next run at the AI limit, and reports other failures', async () => {
    embed.mockRejectedValueOnce(new AiProviderError('RATE_LIMITED', '429'));
    await expect(service().embedPending()).resolves.toBe(0);

    $queryRaw.mockResolvedValueOnce(papers);
    embed.mockRejectedValueOnce(new AiProviderError('ERROR', 'down'));
    await expect(service().embedPending()).rejects.toThrow('down');
    expect($queryRaw).toHaveBeenCalledTimes(2); // only read
  });

  it('never stores a fake vector outside the tests', async () => {
    await expect(service('development', 'fake').embedPending()).resolves.toBe(
      0,
    );
    expect(embed).not.toHaveBeenCalled();
  });
});
