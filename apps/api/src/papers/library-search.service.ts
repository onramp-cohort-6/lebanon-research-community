import {
  HttpException,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type {
  LibrarySearchResponse,
  LibrarySearchResult,
} from '@repo/contracts';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { AI_RATE_LIMIT, TOO_MANY_REQUESTS } from '../auth/rate-limit.constants';
import { RateLimitService } from '../auth/rate-limit.service';
import { KeywordSearchService } from './keyword-search.service';
import { MeaningSearchService } from './meaning-search.service';
import {
  ENOUGH_KEYWORD_RESULTS,
  MEANING_SEARCH_ONLY_WAIT_MS,
  MEANING_SEARCH_WAIT_MS,
  SEARCH_UNAVAILABLE,
} from './papers.constants';

/**
 * "Quoted words" or a -word: the person wants exactly these words. Not -5: in
 * a question it is a number, though the search by words reads it as "without 5".
 */
const EXACT_SEARCH = /"[^"]+"|(^|\s)-[\p{L}"]/u;

/**
 * The one search of a workspace's library (task-105). The person never picks
 * how: papers with the words come first, at no AI cost, and when they are few
 * the papers closest in meaning follow.
 */
@Injectable()
export class LibrarySearchService {
  constructor(
    private readonly keywordSearch: KeywordSearchService,
    private readonly meaningSearch: MeaningSearchService,
    private readonly rateLimit: RateLimitService,
  ) {}

  async search(
    scope: WorkspaceScope,
    query: string,
  ): Promise<LibrarySearchResponse> {
    const byWords = await this.keywordSearch.search(scope, query);
    if (byWords.length >= ENOUGH_KEYWORD_RESULTS || EXACT_SEARCH.test(query)) {
      return { results: byWords };
    }
    const search = this.searchByMeaning(scope, query);
    const byMeaning = byWords.length
      ? await noneIfUnavailable(withTimeLimit(search, MEANING_SEARCH_WAIT_MS))
      : await withTimeLimit(search, MEANING_SEARCH_ONLY_WAIT_MS);
    const found = new Set(byWords.map(({ paper }) => paper.id));
    return {
      results: [
        ...byWords,
        ...byMeaning.filter(({ paper }) => !found.has(paper.id)),
      ],
    };
  }

  /**
   * Counts against the AI limit here, not with @RateLimit() on the route: a
   * search answered by words alone calls no model.
   */
  private async searchByMeaning(scope: WorkspaceScope, query: string) {
    await this.rateLimit.consumeLeniently(
      `library-search:user:${scope.userId}`,
      AI_RATE_LIMIT.limit,
      AI_RATE_LIMIT.windowSeconds,
      TOO_MANY_REQUESTS,
    );
    return this.meaningSearch.search(scope, query);
  }
}

/** A search still running after this long counts as unavailable. */
async function withTimeLimit<T>(search: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const tooSlow = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new ServiceUnavailableException(SEARCH_UNAVAILABLE)),
      ms,
    );
  });
  try {
    return await Promise.race([search, tooSlow]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The papers found by words are worth showing without the others: when the AI
 * is slow, down or past a limit, the search by meaning adds nothing.
 */
async function noneIfUnavailable(
  search: Promise<LibrarySearchResult[]>,
): Promise<LibrarySearchResult[]> {
  try {
    return await search;
  } catch (error) {
    if (isUnavailable(error)) return [];
    throw error;
  }
}

const UNAVAILABLE: number[] = [
  HttpStatus.SERVICE_UNAVAILABLE,
  HttpStatus.TOO_MANY_REQUESTS,
];
const isUnavailable = (error: unknown) =>
  error instanceof HttpException && UNAVAILABLE.includes(error.getStatus());
