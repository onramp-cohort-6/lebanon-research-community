import {
  canAddPapers,
  rateBlockedReason,
  ratingAverage,
  slugFromName,
} from './club-rules';

describe('club rules', () => {
  it.each([
    ['Beirut ML Reading Group', 'beirut-ml-reading-group'],
    ['  Café & Théorie  ', 'cafe-theorie'],
    ['NLP -- 2027!!', 'nlp-2027'],
    ['نادي القراءة', 'club'],
    ['---', 'club'],
  ])('makes the slug of %j', (name, slug) => {
    expect(slugFromName(name)).toBe(slug);
  });

  it('keeps every slug in the database format, even when cut short', () => {
    const slug = slugFromName(`${'a'.repeat(59)} b ${'c'.repeat(80)}`);
    expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(slug.length).toBeLessThanOrEqual(60);
  });

  it('averages ratings, and has none before the first', () => {
    expect(ratingAverage(0, 0)).toBeNull();
    expect(ratingAverage(4, 18)).toBe(4.5);
  });

  it('blocks rating for non-members, admins and the founder', () => {
    expect(rateBlockedReason(null, false)).toBe('NOT_MEMBER');
    expect(rateBlockedReason(null, true)).toBe('NOT_MEMBER');
    expect(rateBlockedReason('ADMIN', false)).toBe('IS_ADMIN');
    expect(rateBlockedReason('ADMIN', true)).toBe('IS_ADMIN');
    expect(rateBlockedReason('MODERATOR', false)).toBeNull();
    expect(rateBlockedReason('MEMBER', false)).toBeNull();
    expect(rateBlockedReason('MEMBER', true)).toBe('IS_FOUNDER');
    expect(rateBlockedReason('MODERATOR', true)).toBe('IS_FOUNDER');
  });
});

describe('canAddPapers', () => {
  it.each([
    ['ADMIN', 'MODERATORS', true],
    ['MODERATOR', 'MODERATORS', true],
    ['MEMBER', 'MODERATORS', false],
    ['ADMIN', 'MEMBERS', true],
    ['MODERATOR', 'MEMBERS', true],
    ['MEMBER', 'MEMBERS', true],
  ] as const)('%s with %s: %s', (role, policy, allowed) => {
    expect(canAddPapers(role, policy)).toBe(allowed);
  });

  it('never lets a member in on a value nobody knows', () => {
    expect(() => canAddPapers('MEMBER', 'EVERYONE')).toThrow();
  });
});
