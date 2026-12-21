import { Link, Text } from '@react-email/components';
import { EmailLayout } from '../layout';

export interface ClubUpdateItem {
  kind: 'SESSION_NEW' | 'SESSION_CHANGED' | 'PAPER';
  title: string;
  /** Beirut time, already formatted, for a session. */
  when?: string;
}

export interface ClubUpdatesEmailProps {
  name?: string;
  /** The Beirut calendar day the summary was made for (YYYY-MM-DD). */
  day: string;
  clubs: { name: string; url: string; items: ClubUpdateItem[] }[];
}

const paragraph = { margin: '0 0 16px', fontSize: '15px', lineHeight: '24px' };

const LABELS: Record<ClubUpdateItem['kind'], string> = {
  SESSION_NEW: 'New session',
  SESSION_CHANGED: 'Session updated',
  PAPER: 'New paper',
};

export function clubUpdatesSubject(props: ClubUpdatesEmailProps): string {
  const [only, ...others] = props.clubs;
  return only && others.length === 0
    ? `What's new in ${only.name}`
    : "What's new in your clubs";
}

function itemLine(item: ClubUpdateItem): string {
  const label = `${LABELS[item.kind]}: ${item.title}`;
  return item.when ? `${label}, ${item.when}` : label;
}

export function ClubUpdatesEmail({ name, clubs }: ClubUpdatesEmailProps) {
  return (
    <EmailLayout preview="What changed in your clubs since yesterday">
      <Text style={paragraph}>{name ? `Hello ${name},` : 'Hello,'}</Text>
      <Text style={paragraph}>
        Here is what changed in your clubs since yesterday.
      </Text>
      {clubs.map((club) => (
        <div key={club.url}>
          <Text style={{ ...paragraph, margin: '0 0 8px', fontWeight: 600 }}>
            <Link href={club.url} style={{ color: '#0b7a55' }}>
              {club.name}
            </Link>
          </Text>
          <ul style={{ margin: '0 0 16px', paddingLeft: '20px' }}>
            {club.items.map((item, i) => (
              <li key={i} style={{ fontSize: '15px', lineHeight: '24px' }}>
                {itemLine(item)}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </EmailLayout>
  );
}

ClubUpdatesEmail.PreviewProps = {
  name: 'Layla Haddad',
  day: '2026-12-24',
  clubs: [
    {
      name: 'Beirut Machine Learning Club',
      url: 'http://localhost:3000/clubs/beirut-ml',
      items: [
        {
          kind: 'SESSION_NEW',
          title: 'Reading group: attention is all you need',
          when: 'Tue 24 Dec, 18:00',
        },
        { kind: 'PAPER', title: 'Deep Residual Learning' },
      ],
    },
    {
      name: 'Cedar Physics Lab',
      url: 'http://localhost:3000/clubs/cedar-physics',
      items: [
        {
          kind: 'SESSION_CHANGED',
          title: 'Journal club',
          when: 'Thu 26 Dec, 16:30',
        },
      ],
    },
  ],
} satisfies ClubUpdatesEmailProps;

export default ClubUpdatesEmail;
