/**
 * Demo people: clearly marked researchers, and connections between them and
 * one real account, to try the connections pages (task-11). Not part of the
 * seed: add them when you want them, remove them when you are done.
 *
 *   npm run db:demo -- add                     connect them to Layla Haddad
 *   npm run db:demo -- add --for you@uni.edu   connect them to your account
 *   npm run db:demo -- remove                  delete every demo person
 *
 * Every demo person's email ends with DEMO_DOMAIN, the only thing `remove`
 * matches, so real accounts are never touched. Deleting a user cascades to
 * their profile, interests, affiliations, posts and connections (including the ones
 * with the real account). Re-running `add` changes nothing that already exists.
 *
 * Keep this file in step with the schema (AGENTS.md): when the user,
 * researcher_profile, researcher_interest, affiliation, post or connection
 * tables change, update it and run both commands once.
 */
import 'dotenv/config';
import { prisma } from '../../src/client';

export const DEMO_DOMAIN = 'demo.cedarscholar.local';
const DEFAULT_FOR = 'layla.haddad@aub.example';
const DAY = 24 * 60 * 60 * 1000;

type DemoPerson = {
  key: string; // email local part
  name: string;
  headline: string;
  city: string;
  isAbroad?: boolean;
  institution?: string; // Organization.shortName, top-level or not
  title?: string;
  interests: string[]; // subtopic slugs
  post?: { category: string; body: string }; // a public post in the feed
};

const DEMO: DemoPerson[] = [
  {
    key: 'sami.aoun',
    interests: ['water-resources', 'civil-engineering'],
    name: 'Sami Aoun',
    headline: 'Lecturer in water resources engineering',
    city: 'Beirut',
    institution: 'AUB',
    title: 'Lecturer',
    post: {
      category: 'EVENT',
      body: 'We are visiting the Litani monitoring station next month and have a few free seats. Write to me to join.',
    },
  },
  {
    key: 'hala.mansour',
    interests: ['neuroscience', 'medical-imaging'],
    name: 'Hala Mansour',
    headline: 'Postdoctoral researcher in neuroscience',
    city: 'Paris',
    isAbroad: true,
    institution: 'USJ',
    title: 'Postdoctoral Researcher',
  },
  {
    key: 'georges.tannous',
    interests: ['materials-science', 'chemistry'],
    name: 'Georges Tannous',
    headline: 'PhD student in materials chemistry',
    city: 'Byblos',
    institution: 'LAU',
    title: 'PhD Student',
  },
  {
    key: 'rima.chehab',
    interests: ['development-economics', 'finance'],
    name: 'Rima Chehab',
    headline: 'Associate Professor of Economics',
    city: 'Tripoli',
    institution: 'UOB',
    title: 'Associate Professor',
  },
  {
    key: 'tarek.daher',
    interests: ['marine-science', 'remote-sensing'],
    name: 'Tarek Daher',
    headline: 'Research engineer, coastal monitoring',
    city: 'Batroun',
    institution: 'CNRS-L Marine',
    title: 'Research Engineer',
  },
  {
    key: 'nour.hamdan',
    interests: ['public-health-policy', 'nutrition'],
    name: 'Nour Hamdan',
    headline: 'Assistant Professor of Public Health',
    city: 'Hadat',
    institution: 'LU',
    title: 'Assistant Professor',
  },
  {
    key: 'jad.karam',
    interests: ['deep-learning', 'generative-models'],
    name: 'Jad Karam',
    headline: 'Machine learning researcher',
    city: 'Berlin',
    isAbroad: true,
    post: {
      category: 'DISCUSSION',
      body: 'Which small, open datasets do you use to teach generative models on a laptop?',
    },
  },
  {
    key: 'yasmine.ghanem',
    interests: ['migration-and-diaspora', 'education'],
    name: 'Yasmine Ghanem',
    headline: 'PhD candidate in archaeology',
    city: 'Saida',
    institution: 'LU',
    title: 'PhD Candidate',
  },
];

// Who asked whom and what happened. "me" is the real account (--for).
type Link = {
  from: string;
  to: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED';
  daysAgo: number;
};
const LINKS: Link[] = [
  // Connected with me: My connections tab
  { from: 'sami.aoun', to: 'me', status: 'ACCEPTED', daysAgo: 40 },
  { from: 'me', to: 'hala.mansour', status: 'ACCEPTED', daysAgo: 25 },
  { from: 'tarek.daher', to: 'me', status: 'ACCEPTED', daysAgo: 12 },
  // Waiting for me: Received tab and the menu badge
  { from: 'georges.tannous', to: 'me', status: 'PENDING', daysAgo: 1 },
  { from: 'rima.chehab', to: 'me', status: 'PENDING', daysAgo: 4 },
  // I asked, no answer yet: Sent tab
  { from: 'me', to: 'nour.hamdan', status: 'PENDING', daysAgo: 3 },
  // I asked and Jad declined: I still see "Request sent" for 30 days
  { from: 'me', to: 'jad.karam', status: 'DECLINED', daysAgo: 6 },
  // Yasmine asked and I declined: she sees "Request sent", I see nothing
  { from: 'yasmine.ghanem', to: 'me', status: 'DECLINED', daysAgo: 8 },
  // Between demo people, so the lists show mutual connections
  { from: 'georges.tannous', to: 'sami.aoun', status: 'ACCEPTED', daysAgo: 30 },
  { from: 'rima.chehab', to: 'hala.mansour', status: 'ACCEPTED', daysAgo: 20 },
  { from: 'rima.chehab', to: 'tarek.daher', status: 'ACCEPTED', daysAgo: 18 },
  { from: 'nour.hamdan', to: 'sami.aoun', status: 'ACCEPTED', daysAgo: 15 },
];

const email = (key: string) => `${key}@${DEMO_DOMAIN}`;

async function add(forEmail: string) {
  const me = await prisma.user.findUnique({
    where: { email: forEmail.toLowerCase() },
    select: { id: true, name: true },
  });
  if (!me)
    throw new Error(
      `No account for ${forEmail}. Sign in once with it, or run npm run db:seed.`,
    );

  const ids = new Map<string, string>([['me', me.id]]);
  for (const p of DEMO) {
    const existed = await prisma.user.findUnique({
      where: { email: email(p.key) },
      select: { id: true },
    });
    const user = await prisma.user.upsert({
      where: { email: email(p.key) },
      create: {
        email: email(p.key),
        name: p.name,
        isConfirmed: true,
        onboardedAt: new Date(),
        profile: {
          create: {
            headline: p.headline,
            city: p.city,
            isAbroad: p.isAbroad ?? false,
          },
        },
      },
      update: {},
      select: { id: true },
    });
    ids.set(p.key, user.id);

    // Only when this run creates the person, so a re-run keeps what they chose
    // since, an empty set included
    if (!existed) {
      // Subtopics that are not seeded are left out
      const subtopics = await prisma.subtopic.findMany({
        where: { slug: { in: p.interests } },
        select: { id: true },
      });
      await prisma.researcherInterest.createMany({
        data: subtopics.map((s) => ({ userId: user.id, subtopicId: s.id })),
      });
      if (p.post) {
        await prisma.post.create({
          data: { ...p.post, authorUserId: user.id, visibility: 'PUBLIC' },
        });
      }
    }

    if (!p.institution) continue;
    const org = await prisma.organization.findFirst({
      where: { shortName: p.institution },
      select: { id: true },
    });
    if (!org) continue; // institutions not seeded: no affiliation
    await prisma.affiliation.upsert({
      where: {
        userId_organizationId: { userId: user.id, organizationId: org.id },
      },
      create: {
        userId: user.id,
        organizationId: org.id,
        title: p.title ?? null,
        isPrimary: true,
      },
      update: {},
    });
  }

  let created = 0;
  for (const link of LINKS) {
    const from = ids.get(link.from)!;
    const to = ids.get(link.to)!;
    // Stored as a sorted pair, like ConnectionsService does
    const [userLowId, userHighId] = [from, to].sort();
    const exists = await prisma.connection.findUnique({
      where: { userLowId_userHighId: { userLowId, userHighId } },
      select: { id: true },
    });
    if (exists) continue; // keep whatever the pair became while trying it
    const requestedAt = new Date(Date.now() - link.daysAgo * DAY);
    await prisma.connection.create({
      data: {
        userLowId,
        userHighId,
        requesterId: from,
        status: link.status,
        requestedAt,
        respondedAt:
          link.status === 'PENDING'
            ? null
            : new Date(requestedAt.getTime() + DAY / 2),
      },
    });
    created++;
  }

  const claimed = await claimPaper(ids.get('jad.karam')!);

  console.log(
    `Demo people ready: ${DEMO.length} people (*@${DEMO_DOMAIN}), ${created} new connections for ${me.name || forEmail}${claimed ? ', 1 paper waiting for a platform admin' : ''}.`,
  );
}

/**
 * Someone says a paper is theirs and is not in its author list, so the
 * platform admins' queue (/paper-reviews) has an entry to try.
 */
async function claimPaper(submitterId: string): Promise<boolean> {
  if (await prisma.paperSubmission.count({ where: { submitterId } })) {
    return false;
  }
  const paper = await prisma.paper.findFirst({
    where: { lookupStatus: 'FOUND', authors: { some: {} } },
    orderBy: { id: 'asc' },
    select: { id: true },
  });
  if (!paper) return false; // no papers seeded
  await prisma.paperSubmission.create({
    data: {
      submitterId,
      paperId: paper.id,
      kind: 'IDENTIFIER',
      status: 'IN_REVIEW',
      reviewItems: { create: { reason: 'AUTHOR_UNCLEAR' } },
    },
  });
  return true;
}

async function remove() {
  const { count } = await prisma.user.deleteMany({
    where: { email: { endsWith: `@${DEMO_DOMAIN}` } },
  });
  console.log(
    `Removed ${count} demo people and their profiles, affiliations, posts, connections and paper requests.`,
  );
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const forAt = rest.indexOf('--for');
  const forEmail = forAt >= 0 ? rest[forAt + 1] : DEFAULT_FOR;
  if (command === 'add') {
    if (!forEmail) throw new Error('--for needs an email');
    await add(forEmail);
  } else if (command === 'remove') {
    await remove();
  } else {
    console.error(
      'Usage: npm run db:demo -- add [--for you@example.com] | remove',
    );
    process.exitCode = 1;
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
