import type { ClubUpdatesEmailProps } from '@repo/emails';

const TIME_ZONE = 'Asia/Beirut';

/** What `app.club_updates_for` returns, one row per item. */
export interface ClubUpdateRow {
  workspace_id: string;
  club_name: string;
  club_slug: string;
  item: string;
  title: string;
  at: Date;
  starts_at: Date | null;
}

const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The Beirut calendar day of an instant, as YYYY-MM-DD. */
export function beirutDay(at: Date): string {
  return dayFormat.format(at);
}

const whenFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** A session time in Beirut time, like `Tue 24 Dec, 18:00`. */
export function formatBeirutTime(at: Date): string {
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    whenFormat.formatToParts(at).find((p) => p.type === type)?.value ?? '';
  return `${part('weekday')} ${part('day')} ${part('month')}, ${part('hour')}:${part('minute')}`;
}

const KINDS = new Set(['SESSION_NEW', 'SESSION_CHANGED', 'PAPER']);

/**
 * Groups the function's rows (already ordered by club) into the email's
 * props. A row of an unknown kind is skipped, so a newer database function
 * cannot break an older sender.
 */
export function buildEmailProps(input: {
  name: string;
  day: string;
  appUrl: string;
  rows: ClubUpdateRow[];
}): ClubUpdatesEmailProps {
  const clubs = new Map<string, ClubUpdatesEmailProps['clubs'][number]>();
  for (const row of input.rows) {
    if (!KINDS.has(row.item)) continue;
    let club = clubs.get(row.workspace_id);
    if (!club) {
      club = {
        name: row.club_name,
        url: `${input.appUrl}/clubs/${row.club_slug}`,
        items: [],
      };
      clubs.set(row.workspace_id, club);
    }
    club.items.push({
      kind: row.item as ClubUpdatesEmailProps['clubs'][number]['items'][number]['kind'],
      title: row.title,
      when: row.starts_at ? formatBeirutTime(row.starts_at) : undefined,
    });
  }
  return {
    name: input.name || undefined,
    day: input.day,
    clubs: [...clubs.values()],
  };
}
