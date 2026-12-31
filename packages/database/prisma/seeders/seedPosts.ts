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

type CommentSeed = {
  id: string;
  post: string;
  parent?: string;
  email: string;
  hoursAgo: number;
  body: string;
};

const COMMENTS: CommentSeed[] = [
  {
    id: id(651),
    post: id(602),
    email: 'omar.itani@example.com',
    hoursAgo: 7,
    body: 'A short replication study. They see the method, the doubt and the result in six pages.',
  },
  {
    id: id(652),
    post: id(602),
    parent: id(651),
    email: 'layla.haddad@aub.example',
    hoursAgo: 6,
    body: 'Good idea. I had not thought of starting with a replication.',
  },
  {
    id: id(653),
    post: id(605),
    email: 'rana.khoury@lau.example',
    hoursAgo: 40,
    body: 'Yes, and 90% is what most of the radiology papers use.',
  },
];

const REACTIONS: { post: string; email: string; type: string }[] = [
  { post: id(601), email: 'layla.haddad@aub.example', type: 'LIKE' },
  { post: id(601), email: 'rana.khoury@lau.example', type: 'LIKE' },
  { post: id(602), email: 'omar.itani@example.com', type: 'LIKE' },
  { post: id(607), email: 'layla.haddad@aub.example', type: 'CONGRATULATE' },
  { post: id(607), email: 'karim.nassar@cnrs.example', type: 'CONGRATULATE' },
  { post: id(607), email: 'maya.fares@lu.example', type: 'LIKE' },
];

/** A few public and club posts for the feed, with comments and reactions; safe to re-run. */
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

  const userId = async (email: string) =>
    (
      await prisma.user.findUniqueOrThrow({
        where: { email },
        select: { id: true },
      })
    ).id;
  for (const seed of COMMENTS) {
    await prisma.postComment.upsert({
      where: { id: seed.id },
      create: {
        id: seed.id,
        postId: seed.post,
        parentId: seed.parent,
        userId: await userId(seed.email),
        body: seed.body,
        createdAt: new Date(Date.now() - seed.hoursAgo * 60 * 60 * 1000),
      },
      update: {},
    });
  }
  for (const { post, email, type } of REACTIONS) {
    await prisma.postReaction.createMany({
      data: { postId: post, userId: await userId(email), type },
      skipDuplicates: true,
    });
  }

  console.log(
    `Seeded ${POSTS.length} posts, ${COMMENTS.length} comments and ${REACTIONS.length} reactions`,
  );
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
