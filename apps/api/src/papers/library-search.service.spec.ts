import { Test } from '@nestjs/testing';
import {
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { RateLimitService } from '../auth/rate-limit.service';
import { TooManyRequestsException } from '../common/exceptions';
import { KeywordSearchService } from './keyword-search.service';
import { LibrarySearchService } from './library-search.service';
import { MeaningSearchService } from './meaning-search.service';
import {
  MEANING_SEARCH_ONLY_WAIT_MS,
  MEANING_SEARCH_WAIT_MS,
} from './papers.constants';

const scope = {
  workspaceId: 'workspace-1',
  userId: 'user-1',
  role: 'MEMBER' as const,
};
const papers = (...ids: string[]) =>
  ids.map((id) => ({ paper: { id }, snippet: null }));

describe('LibrarySearchService', () => {
  const byWords = jest.fn();
  const byMeaning = jest.fn();
  const consumeLeniently = jest.fn();
  let service: LibrarySearchService;

  const found = async (query = 'cedar growth') =>
    (await service.search(scope, query)).results.map((r) => r.paper.id);

  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        LibrarySearchService,
        { provide: KeywordSearchService, useValue: { search: byWords } },
        { provide: MeaningSearchService, useValue: { search: byMeaning } },
        { provide: RateLimitService, useValue: { consumeLeniently } },
      ],
    }).compile();
    service = module.get(LibrarySearchService);
  });

  it('makes no AI call, and counts none, when enough papers have the words', async () => {
    byWords.mockResolvedValue(papers('a', 'b', 'c'));

    await expect(found()).resolves.toEqual(['a', 'b', 'c']);
    expect(byMeaning).not.toHaveBeenCalled();
    expect(consumeLeniently).not.toHaveBeenCalled();
  });

  it('adds the papers close in meaning after a few word matches, none twice', async () => {
    byWords.mockResolvedValue(papers('a', 'b'));
    byMeaning.mockResolvedValue(papers('c', 'a', 'd'));

    await expect(found()).resolves.toEqual(['a', 'b', 'c', 'd']);
  });

  it.each([
    '"cedar growth"',
    'cedar -growth',
    '-growth cedar',
    '-"tree rings"',
  ])('stays exact for %s', async (query) => {
    byWords.mockResolvedValue([]);

    await expect(found(query)).resolves.toEqual([]);
    expect(byMeaning).not.toHaveBeenCalled();
  });

  it.each([
    'self-attention',
    'why do trees grow - and when',
    'a 5" pipe',
    'how do cedars survive at -5 degrees',
  ])('does not take %s for an exact search', async (query) => {
    byWords.mockResolvedValue([]);
    byMeaning.mockResolvedValue(papers('a'));

    await expect(found(query)).resolves.toEqual(['a']);
  });

  const unavailable = [
    new ServiceUnavailableException('Search is not available right now.'),
    new TooManyRequestsException('This workspace used its AI calls.', 60),
  ];

  it.each(unavailable)(
    'still shows the word matches after: %s',
    async (error) => {
      byWords.mockResolvedValue(papers('a'));
      byMeaning.mockRejectedValue(error);

      await expect(found()).resolves.toEqual(['a']);
    },
  );

  it.each(unavailable)(
    'passes the error on when no paper has the words: %s',
    async (error) => {
      byWords.mockResolvedValue([]);
      byMeaning.mockRejectedValue(error);

      await expect(found()).rejects.toBe(error);
    },
  );

  it('still shows the word matches past the AI limit per minute, with no call', async () => {
    byWords.mockResolvedValue(papers('a'));
    consumeLeniently.mockRejectedValue(new TooManyRequestsException('', 60));

    await expect(found()).resolves.toEqual(['a']);
    expect(byMeaning).not.toHaveBeenCalled();
  });

  it('does not hide other errors, such as access lost meanwhile', async () => {
    byWords.mockResolvedValue(papers('a'));
    byMeaning.mockRejectedValue(new ForbiddenException());

    await expect(found()).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('shows the word matches without waiting long for a slow AI', async () => {
    jest.useFakeTimers();
    try {
      byWords.mockResolvedValue(papers('a'));
      byMeaning.mockReturnValue(new Promise(() => {}));

      const results = found();
      await jest.advanceTimersByTimeAsync(MEANING_SEARCH_WAIT_MS);
      await expect(results).resolves.toEqual(['a']);
    } finally {
      jest.useRealTimers();
    }
  });

  it('answers 503 for a slow AI when no paper has the words', async () => {
    jest.useFakeTimers();
    try {
      byWords.mockResolvedValue([]);
      byMeaning.mockReturnValue(new Promise(() => {}));

      const refused = expect(found()).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
      await jest.advanceTimersByTimeAsync(MEANING_SEARCH_ONLY_WAIT_MS);
      await refused;
    } finally {
      jest.useRealTimers();
    }
  });
});
