import { PrismaClient } from '../../src/generated/prisma/client';

/**
 * The fixed topic tree (task-25). Order here is the display order. Slugs are
 * what the wire and the other seeders use, so they never change; a renamed
 * topic or subtopic keeps its slug.
 */
const TOPICS: {
  slug: string;
  name: string;
  subtopics: [slug: string, name: string][];
}[] = [
  {
    slug: 'machine-learning',
    name: 'Machine learning',
    subtopics: [
      ['machine-learning-methods', 'Machine learning'],
      ['deep-learning', 'Deep learning'],
      ['generative-models', 'Generative models'],
      ['reinforcement-learning', 'Reinforcement learning'],
      ['data-science', 'Data science'],
    ],
  },
  {
    slug: 'nlp',
    name: 'Language & NLP',
    subtopics: [
      ['natural-language-processing', 'Natural language processing'],
      ['large-language-models', 'Large language models'],
      ['arabic-language-processing', 'Arabic language processing'],
      ['machine-translation', 'Machine translation'],
      ['information-retrieval', 'Information retrieval'],
    ],
  },
  {
    slug: 'computer-vision',
    name: 'Computer vision',
    subtopics: [
      ['image-recognition', 'Image recognition'],
      ['robotics', 'Robotics'],
      ['remote-sensing', 'Remote sensing'],
      ['video-analysis', 'Video analysis'],
    ],
  },
  {
    slug: 'biology',
    name: 'Biology & medicine',
    subtopics: [
      ['biomedical-engineering', 'Biomedical engineering'],
      ['medical-imaging', 'Medical imaging'],
      ['genomics', 'Genomics'],
      ['neuroscience', 'Neuroscience'],
      ['clinical-research', 'Clinical research'],
    ],
  },
  {
    slug: 'climate',
    name: 'Climate & ocean',
    subtopics: [
      ['climate-science', 'Climate science'],
      ['water-resources', 'Water resources'],
      ['marine-science', 'Marine science'],
      ['air-quality', 'Air quality'],
      ['agriculture', 'Agriculture'],
    ],
  },
  {
    slug: 'materials',
    name: 'Materials & energy',
    subtopics: [
      ['materials-science', 'Materials science'],
      ['renewable-energy', 'Renewable energy'],
      ['energy-storage', 'Energy storage'],
      ['chemistry', 'Chemistry'],
    ],
  },
  {
    slug: 'public-health',
    name: 'Public health',
    subtopics: [
      ['public-health-policy', 'Public health'],
      ['epidemiology', 'Epidemiology'],
      ['mental-health', 'Mental health'],
      ['nutrition', 'Nutrition'],
    ],
  },
  {
    slug: 'economics',
    name: 'Economics & society',
    subtopics: [
      ['development-economics', 'Development economics'],
      ['finance', 'Finance'],
      ['education', 'Education'],
      ['migration-and-diaspora', 'Migration and diaspora'],
    ],
  },
  {
    slug: 'engineering',
    name: 'Engineering',
    subtopics: [
      ['civil-engineering', 'Civil engineering'],
      ['electrical-engineering', 'Electrical engineering'],
      ['mechanical-engineering', 'Mechanical engineering'],
      ['software-engineering', 'Software engineering'],
      ['cybersecurity', 'Cybersecurity'],
    ],
  },
];

/** Creates or updates the tree by slug; safe to re-run. */
export async function seedTopics(prisma: PrismaClient) {
  for (const [position, { slug, name, subtopics }] of TOPICS.entries()) {
    const topic = await prisma.topic.upsert({
      where: { slug },
      create: { slug, name, position },
      update: { name, position },
      select: { id: true },
    });
    for (const [index, [subSlug, subName]] of subtopics.entries()) {
      const data = { topicId: topic.id, name: subName, position: index };
      await prisma.subtopic.upsert({
        where: { slug: subSlug },
        create: { slug: subSlug, ...data },
        update: data,
      });
    }
  }
  console.log(`Seeded ${TOPICS.length} topics`);
}

/** The ids of seeded subtopics, for the seeders that tag things. */
export async function subtopicIdsOf(prisma: PrismaClient, slugs: string[]) {
  const found = await prisma.subtopic.findMany({
    where: { slug: { in: slugs } },
    select: { id: true },
  });
  if (found.length !== slugs.length) {
    throw new Error(`Unknown subtopic among ${slugs.join(', ')}`);
  }
  return found.map((s) => s.id);
}
