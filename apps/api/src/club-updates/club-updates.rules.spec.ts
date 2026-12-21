import {
  beirutDay,
  buildEmailProps,
  formatBeirutTime,
  type ClubUpdateRow,
} from './club-updates.rules';

describe('beirutDay', () => {
  it('rolls over at Beirut midnight in winter (UTC+2)', () => {
    expect(beirutDay(new Date('2026-12-23T21:59:59Z'))).toBe('2026-12-23');
    expect(beirutDay(new Date('2026-12-23T22:00:00Z'))).toBe('2026-12-24');
  });

  it('rolls over at Beirut midnight in summer (UTC+3)', () => {
    expect(beirutDay(new Date('2026-07-01T20:59:59Z'))).toBe('2026-07-01');
    expect(beirutDay(new Date('2026-07-01T21:00:00Z'))).toBe('2026-07-02');
  });

  it('gives the 08:00 run its own date', () => {
    expect(beirutDay(new Date('2026-12-24T06:00:00Z'))).toBe('2026-12-24');
  });
});

describe('formatBeirutTime', () => {
  it('writes weekday, day, month and 24-hour Beirut time', () => {
    expect(formatBeirutTime(new Date('2026-12-24T16:00:00Z'))).toBe(
      'Thu 24 Dec, 18:00',
    );
  });

  it('pads the hour and minute', () => {
    expect(formatBeirutTime(new Date('2026-12-24T07:05:00Z'))).toBe(
      'Thu 24 Dec, 09:05',
    );
  });
});

describe('buildEmailProps', () => {
  const row = (over: Partial<ClubUpdateRow>): ClubUpdateRow => ({
    workspace_id: 'a',
    club_name: 'Alpha',
    club_slug: 'alpha',
    item: 'PAPER',
    title: 'A paper',
    at: new Date('2026-12-24T05:00:00Z'),
    starts_at: null,
    ...over,
  });

  it('groups the rows by club in the order given and formats session times', () => {
    const props = buildEmailProps({
      name: 'Layla',
      day: '2026-12-24',
      appUrl: 'http://app.test',
      rows: [
        row({ item: 'PAPER', title: 'P1' }),
        row({
          item: 'SESSION_NEW',
          title: 'S1',
          starts_at: new Date('2026-12-24T16:00:00Z'),
        }),
        row({
          workspace_id: 'b',
          club_name: 'Beta',
          club_slug: 'beta',
          item: 'SESSION_CHANGED',
          title: 'S2',
          starts_at: new Date('2026-12-25T07:30:00Z'),
        }),
      ],
    });

    expect(props).toEqual({
      name: 'Layla',
      day: '2026-12-24',
      clubs: [
        {
          name: 'Alpha',
          url: 'http://app.test/clubs/alpha',
          items: [
            { kind: 'PAPER', title: 'P1', when: undefined },
            { kind: 'SESSION_NEW', title: 'S1', when: 'Thu 24 Dec, 18:00' },
          ],
        },
        {
          name: 'Beta',
          url: 'http://app.test/clubs/beta',
          items: [
            {
              kind: 'SESSION_CHANGED',
              title: 'S2',
              when: 'Fri 25 Dec, 09:30',
            },
          ],
        },
      ],
    });
  });

  it('leaves the name out when the person has none, and skips unknown kinds', () => {
    const props = buildEmailProps({
      name: '',
      day: '2026-12-24',
      appUrl: 'http://app.test',
      rows: [row({ item: 'SOMETHING_NEW' })],
    });

    expect(props.name).toBeUndefined();
    expect(props.clubs).toEqual([]);
  });
});
