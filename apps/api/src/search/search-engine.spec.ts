import { Logger } from '@nestjs/common';
import { MeiliError, type MeiliClient } from './meili.client';
import { SearchEngine, equals } from './search-engine';
import { BREAKER_FAILURES, BREAKER_OPEN_MS } from './search.constants';

describe('SearchEngine.search', () => {
  const request = jest.fn();
  const engine = () => new SearchEngine({ request } as unknown as MeiliClient);
  const ask = (e: SearchEngine) =>
    e.search({ kind: 'PAPER', q: 'x', limit: 5 });
  const answer = { hits: [{ id: 'a' }], estimatedTotalHits: 1 };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    request.mockReset();
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('returns null instead of throwing', async () => {
    request.mockRejectedValue(new Error('timeout'));
    await expect(ask(engine())).resolves.toBeNull();
  });

  it('stops asking after failures in a row, then tries again', async () => {
    const e = engine();
    request.mockRejectedValue(new Error('timeout'));
    for (let n = 0; n < BREAKER_FAILURES + 5; n++) await ask(e);
    expect(request).toHaveBeenCalledTimes(BREAKER_FAILURES);

    jest.advanceTimersByTime(BREAKER_OPEN_MS);
    request.mockResolvedValue(answer);
    await expect(ask(e)).resolves.toEqual({ ids: ['a'], total: 1 });
  });

  it('counts searches that failed at the same time as one', async () => {
    const e = engine();
    const together = () =>
      Promise.all(Array.from({ length: BREAKER_FAILURES + 1 }, () => ask(e)));
    request.mockRejectedValue(new Error('timeout'));
    for (let n = 1; n < BREAKER_FAILURES; n++) await together();
    expect(e.available).toBe(true);
    await together();
    expect(e.available).toBe(false);
  });

  it('does not ask for a text that would return everything', async () => {
    const e = engine();
    const clubs = (q: string) => e.search({ kind: 'CLUB', q, limit: 5 });
    await expect(clubs('-cedar')).resolves.toBeNull();
    expect(request).not.toHaveBeenCalled();
    request.mockResolvedValue(answer);
    await expect(clubs('an')).resolves.not.toBeNull(); // the start of Anna
  });

  it('counts only failures in a row', async () => {
    const e = engine();
    for (let n = 0; n < BREAKER_FAILURES * 2; n++) {
      request.mockRejectedValueOnce(new Error('timeout'));
      await ask(e);
      request.mockResolvedValueOnce(answer);
      await expect(ask(e)).resolves.not.toBeNull();
    }
  });

  it('keeps asking while the index is only not built yet', async () => {
    const e = engine();
    request.mockRejectedValue(new MeiliError('no', 404, 'index_not_found'));
    for (let n = 0; n < BREAKER_FAILURES + 2; n++) await ask(e);
    expect(request).toHaveBeenCalledTimes(BREAKER_FAILURES + 2);
  });
});

it('quotes a filter value, so it cannot add a condition', () => {
  expect(equals('city', 'x" OR city != "')).toBe(
    'city = "x\\" OR city != \\""',
  );
  expect(equals('city', '\\')).toBe('city = "\\\\"');
  expect(equals('abroad', true)).toBe('abroad = true');
});
