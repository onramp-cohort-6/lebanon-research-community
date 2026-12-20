import { PrismaClient } from '../../src/generated/prisma/client';

type SessionSeed = {
  id: string;
  club: string; // slug from seedWorkspaces
  host: string; // a moderator or admin of that club
  title: string;
  daysAhead: number;
  hour: number;
  location: string | null;
  meetingUrl: string | null;
};

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

// Ids and titles match the web app's mock fixtures: the fake posts and the
// fake AI preparation still point at them (task-46)
const SESSIONS: SessionSeed[] = [
  {
    id: id(401),
    club: 'beirut-ai-reading-club',
    host: 'layla.haddad@aub.example',
    title: 'Attention Is All You Need, sections 3–4',
    daysAhead: 2,
    hour: 18,
    location: 'AUB, Bechtel 314',
    meetingUrl: null,
  },
  {
    id: id(403),
    club: 'aub-ai-lab',
    host: 'layla.haddad@aub.example',
    title: 'Lab meeting: evaluation plan',
    daysAhead: 3,
    hour: 10,
    location: 'AUB, Van Dyck 201',
    meetingUrl: null,
  },
  {
    id: id(404),
    club: 'biomed-journal-club',
    host: 'rana.khoury@lau.example',
    title: 'Reading a diagnostic accuracy study',
    daysAhead: 5,
    hour: 17,
    location: null,
    meetingUrl: 'https://meet.example.com/biomed-journal-club',
  },
];

const daysFromNow = (days: number, hour: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  return date;
};

/**
 * Schedules one session per seeded club; safe to re-run. A seeded session
 * that has passed moves ahead again, so the demo always has some.
 */
export async function seedClubSessions(prisma: PrismaClient) {
  for (const seed of SESSIONS) {
    const workspace = await prisma.workspace.findUniqueOrThrow({
      where: { slug: seed.club },
      select: { id: true },
    });
    const host = await prisma.user.findUniqueOrThrow({
      where: { email: seed.host },
      select: { id: true },
    });
    const startsAt = daysFromNow(seed.daysAhead, seed.hour);
    await prisma.clubSession.upsert({
      where: { id: seed.id },
      create: {
        id: seed.id,
        workspaceId: workspace.id,
        hostId: host.id,
        title: seed.title,
        startsAt,
        location: seed.location,
        meetingUrl: seed.meetingUrl,
      },
      update: {},
    });
    await prisma.clubSession.updateMany({
      where: { id: seed.id, startsAt: { lt: new Date() } },
      data: { startsAt },
    });
  }

  console.log(`Seeded ${SESSIONS.length} club sessions`);
}
