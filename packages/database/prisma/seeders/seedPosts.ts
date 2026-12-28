import { PrismaClient } from '../../src/generated/prisma/client';

type PostSeed = {
  id: string;
  author: { email: string } | { institution: string }; // key from seedInstitutions
  club?: string; // slug from seedWorkspaces: only its members see the post
  category: string;
  hoursAgo: number;
  body: string;
};

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const POSTS: PostSeed[] = [
  {
    id: id(601),
    author: { institution: 'aub' },
    category: 'CALL_FOR_PAPERS',
    hoursAgo: 5,
    body: 'The student research day is looking for posters from every faculty. Work in progress is welcome: one page is enough to apply.',
  },
  {
    id: id(602),
    author: { email: 'layla.haddad@aub.example' },
    category: 'DISCUSSION',
    hoursAgo: 9,
    body: 'What do you give first-year students as their very first paper to read? I am looking for something short, with one clear idea.',
  },
  {
    id: id(603),
    author: { email: 'elie.saad@aub.example' },
    club: 'beirut-ai-reading-club',
    category: 'EVENT',
    hoursAgo: 20,
    body: 'For Thursday, please read sections 3 and 4 only. Bring one question about multi-head attention.',
  },
  {
    id: id(604),
    author: { email: 'rana.khoury@lau.example' },
    category: 'OPENING',
    hoursAgo: 30,
    body: 'Our imaging group has a place for a master’s student from February. Some Python is needed; experience with medical images is not.',
  },
  {
    id: id(605),
    author: { email: 'maya.fares@lu.example' },
    club: 'biomed-journal-club',
    category: 'DISCUSSION',
    hoursAgo: 50,
    body: 'Should we compare sensitivity at a fixed specificity next time? The last two papers were hard to put side by side.',
  },
  {
    id: id(606),
    author: { email: 'karim.nassar@cnrs.example' },
    category: 'ANNOUNCEMENT',
    hoursAgo: 75,
    body: 'We are starting a small mailing group for people who measure water quality along the coast. Write to me if you want to join.',
  },
  {
    id: id(607),
    author: { email: 'omar.itani@example.com' },
    category: 'ACHIEVEMENT',
    hoursAgo: 200,
    body: 'I finished my first replication of a published result. It took three weeks longer than planned and taught me more than any course.',
  },
];

/** A few public and club posts for the feed; safe to re-run. */
export async function seedPosts(
  prisma: PrismaClient,
  institutions: Map<string, string>,
) {
  for (const seed of POSTS) {
    const workspace = seed.club
      ? await prisma.workspace.findUniqueOrThrow({
          where: { slug: seed.club },
          select: { id: true },
        })
      : null;
    await prisma.post.upsert({
      where: { id: seed.id },
      create: {
        id: seed.id,
        ...(await authorOf(prisma, seed, institutions)),
        category: seed.category,
        visibility: workspace ? 'WORKSPACE' : 'PUBLIC',
        workspaceId: workspace?.id ?? null,
        body: seed.body,
        createdAt: new Date(Date.now() - seed.hoursAgo * 60 * 60 * 1000),
      },
      update: {},
    });
  }

  console.log(`Seeded ${POSTS.length} posts`);
}

async function authorOf(
  prisma: PrismaClient,
  { author }: PostSeed,
  institutions: Map<string, string>,
) {
  if ('email' in author) {
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: author.email },
      select: { id: true },
    });
    return { authorUserId: user.id };
  }
  const organizationId = institutions.get(author.institution);
  if (!organizationId) {
    throw new Error(`Unknown institution "${author.institution}"`);
  }
  return { authorOrganizationId: organizationId };
}
