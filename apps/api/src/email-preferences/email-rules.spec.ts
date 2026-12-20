import { consentChanges, shouldAsk } from './email-rules';

const DAY = 24 * 60 * 60 * 1000;
const now = new Date('2026-12-20T12:00:00Z');
const daysAgo = (n: number) => new Date(now.getTime() - n * DAY);

describe('shouldAsk', () => {
  const base = { onboarded: true, agreedAt: null, promptedAt: null };

  it('does not ask someone who has not finished onboarding', () => {
    expect(shouldAsk({ ...base, onboarded: false }, now)).toBe(false);
  });

  it('never asks again once something was agreed to', () => {
    expect(
      shouldAsk(
        { ...base, agreedAt: daysAgo(400), promptedAt: daysAgo(400) },
        now,
      ),
    ).toBe(false);
  });

  it('asks someone who was never asked', () => {
    expect(shouldAsk(base, now)).toBe(true);
  });

  it('waits 60 days after the last answer', () => {
    expect(shouldAsk({ ...base, promptedAt: daysAgo(59) }, now)).toBe(false);
    expect(shouldAsk({ ...base, promptedAt: daysAgo(60) }, now)).toBe(true);
    expect(shouldAsk({ ...base, promptedAt: daysAgo(61) }, now)).toBe(true);
  });
});

describe('consentChanges', () => {
  const off = { notifications: false, clubUpdates: false, news: false };

  it('reports nothing when nothing changed', () => {
    expect(consentChanges(off, off)).toEqual([]);
  });

  it('reports each category turned on or off', () => {
    expect(consentChanges(off, { ...off, notifications: true })).toEqual([
      { category: 'NOTIFICATIONS', granted: true },
    ]);
    expect(consentChanges(off, { ...off, clubUpdates: true })).toEqual([
      { category: 'CLUB_UPDATES', granted: true },
    ]);
    expect(consentChanges(off, { ...off, news: true })).toEqual([
      { category: 'NEWS', granted: true },
    ]);
    expect(consentChanges({ ...off, news: true }, off)).toEqual([
      { category: 'NEWS', granted: false },
    ]);
  });

  it('reports all three together', () => {
    const on = { notifications: true, clubUpdates: true, news: true };
    expect(consentChanges(off, on)).toEqual([
      { category: 'NOTIFICATIONS', granted: true },
      { category: 'CLUB_UPDATES', granted: true },
      { category: 'NEWS', granted: true },
    ]);
    expect(consentChanges(on, off)).toEqual([
      { category: 'NOTIFICATIONS', granted: false },
      { category: 'CLUB_UPDATES', granted: false },
      { category: 'NEWS', granted: false },
    ]);
  });
});
