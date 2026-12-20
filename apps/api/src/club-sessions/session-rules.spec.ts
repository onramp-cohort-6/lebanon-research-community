import { BadRequestException } from '@nestjs/common';
import {
  assertCanHost,
  assertFutureStart,
  upcomingSince,
} from './session-rules';

const now = new Date('2026-12-20T18:00:00.000Z');
const at = (iso: string) => new Date(iso);

describe('session rules', () => {
  it('keeps a session listed for two hours after it starts', () => {
    expect(upcomingSince(now)).toEqual(at('2026-12-20T16:00:00.000Z'));
  });

  it('accepts a time ahead and refuses now or the past', () => {
    expect(() =>
      assertFutureStart(at('2026-12-20T18:00:01.000Z'), now),
    ).not.toThrow();
    for (const iso of ['2026-12-20T18:00:00.000Z', '2026-12-19T18:00:00.000Z'])
      expect(() => assertFutureStart(at(iso), now)).toThrow(
        BadRequestException,
      );
  });

  it('lets a started session keep its time, but not move to another past one', () => {
    const started = at('2026-12-20T17:30:00.000Z');
    expect(() =>
      assertFutureStart(at('2026-12-20T17:30:00.000Z'), now, started),
    ).not.toThrow();
    expect(() =>
      assertFutureStart(at('2026-12-20T17:00:00.000Z'), now, started),
    ).toThrow(BadRequestException);
  });

  it('lets moderators and admins host, not members or outsiders', () => {
    expect(() => assertCanHost('MODERATOR')).not.toThrow();
    expect(() => assertCanHost('ADMIN')).not.toThrow();
    expect(() => assertCanHost('MEMBER')).toThrow(BadRequestException);
    expect(() => assertCanHost(undefined)).toThrow(BadRequestException);
  });
});
