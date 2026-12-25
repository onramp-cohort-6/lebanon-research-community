// The demo's content (task-29): invented achievements and ratings of the
// seeded people. Emails, slugs and institution keys come from seedPeople,
// seedWorkspaces and seedInstitutions; ids are fixed so a re-run finds them.

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const LAYLA = 'layla.haddad@aub.example';
const NADINE = 'research.office@aub.example'; // admin of all of AUB
const KARIM = 'karim.nassar@cnrs.example';
const RANA = 'rana.khoury@lau.example';
const ELIE = 'elie.saad@aub.example';
const MAYA = 'maya.fares@lu.example';
const OMAR = 'omar.itani@example.com';

export type AchievementSeed = {
  id: string;
  owner: string;
  type: 'PUBLICATION' | 'GRANT' | 'AWARD' | 'PATENT' | 'CONFERENCE' | 'DATASET';
  title: string;
  year: number;
  institution?: string; // the organization asked to verify
  verifiedBy?: string; // an admin of that whole institution, never the owner
  pending?: boolean; // asked, waiting in the institution's queue
};

export const ACHIEVEMENTS: AchievementSeed[] = [
  {
    id: id(501),
    owner: LAYLA,
    type: 'PUBLICATION',
    title: 'Reading comprehension benchmarks for Levantine Arabic (demo entry)',
    year: 2025,
    institution: 'aub',
    verifiedBy: NADINE,
  },
  {
    id: id(502),
    owner: LAYLA,
    type: 'GRANT',
    title: 'University seed grant: language tools for Arabic (demo entry)',
    year: 2024,
    institution: 'aub',
    verifiedBy: NADINE,
  },
  {
    id: id(503),
    owner: LAYLA,
    type: 'DATASET',
    title: 'Annotated Arabic question set for classroom use (demo entry)',
    year: 2026,
    institution: 'aub',
    pending: true,
  },
  {
    id: id(504),
    owner: ELIE,
    type: 'CONFERENCE',
    title: 'Talk: low-cost grippers for teaching robotics (demo entry)',
    year: 2026,
    institution: 'aub',
    verifiedBy: NADINE,
  },
  {
    id: id(505),
    owner: KARIM,
    type: 'DATASET',
    title: 'Coastal temperature readings, Batroun (demo entry)',
    year: 2024,
  },
  {
    id: id(506),
    owner: RANA,
    type: 'AWARD',
    title: 'Teaching award, biomedical engineering (demo entry)',
    year: 2025,
  },
];

// One rating per member; an admin or the founder may not rate (club-rules.ts)
export type RatingSeed = {
  club: string;
  by: string;
  stars: number;
  clarity: number | null;
  activity: number | null;
  mentorship: number | null;
  review: string | null;
};

/** m in the ranking formula: RANKING_WEIGHT in apps/api rating-rules.ts (a test compares them). */
export const SEED_RANKING_WEIGHT = 10;

export const RATINGS: RatingSeed[] = [
  {
    club: 'beirut-ai-reading-club',
    by: ELIE,
    stars: 5,
    clarity: 5,
    activity: 5,
    mentorship: 4,
    review:
      'The plain-English walkthrough at the start makes every paper fair.',
  },
  {
    club: 'beirut-ai-reading-club',
    by: OMAR,
    stars: 5,
    clarity: 5,
    activity: 4,
    mentorship: null,
    review:
      'Easy to follow from abroad, and the discussion stays on the paper.',
  },
  {
    club: 'beirut-ai-reading-club',
    by: MAYA,
    stars: 4,
    clarity: 4,
    activity: 5,
    mentorship: 4,
    review: null,
  },
  {
    club: 'biomed-journal-club',
    by: MAYA,
    stars: 4,
    clarity: 4,
    activity: 3,
    mentorship: 5,
    review: 'Students present and faculty answer: a good place to practise.',
  },
  {
    club: 'biomed-journal-club',
    by: KARIM,
    stars: 4,
    clarity: null,
    activity: 3,
    mentorship: 4,
    review: null,
  },
  // A club nobody rated ranks at the platform average, above any club below it
  {
    club: 'aub-ai-lab',
    by: NADINE,
    stars: 4,
    clarity: 3,
    activity: 4,
    mentorship: 4,
    review: null,
  },
  {
    club: 'aub-ai-lab',
    by: ELIE,
    stars: 3,
    clarity: 3,
    activity: 3,
    mentorship: 4,
    review: 'Useful meetings, though the agenda often comes late.',
  },
];

export type ConnectionSeed = {
  from: string;
  to: string;
  accepted: boolean;
  daysAgo: number;
};

export const CONNECTIONS: ConnectionSeed[] = [
  // The demo signs in as Karim and accepts this one
  { from: LAYLA, to: KARIM, accepted: false, daysAgo: 1 },
  { from: MAYA, to: LAYLA, accepted: false, daysAgo: 2 },
  { from: ELIE, to: LAYLA, accepted: true, daysAgo: 60 },
  { from: LAYLA, to: RANA, accepted: true, daysAgo: 45 },
  { from: OMAR, to: LAYLA, accepted: true, daysAgo: 30 },
  { from: KARIM, to: MAYA, accepted: true, daysAgo: 20 },
];

/** The subtopics of each demo paper in the public catalog, by arXiv id. */
export const PAPER_SUBTOPICS: Record<string, string[]> = {
  '2201.11903': ['large-language-models', 'natural-language-processing'],
  '2403.18350': [
    'information-retrieval',
    'arabic-language-processing',
    'large-language-models',
  ],
  '2106.02118': ['medical-imaging', 'clinical-research'],
  '2410.12850': ['deep-learning', 'natural-language-processing'],
};

/** One plain-English sentence for each demo paper's card, by arXiv id. */
export const PAPER_TAKEAWAYS: Record<string, string> = {
  '2201.11903':
    'Showing a large language model a few worked examples with their steps makes it much better at maths and reasoning questions.',
  '2403.18350':
    'A simple benchmark for searching Arabic text by meaning, tested on how well it helps an AI answer questions from documents.',
  '2106.02118':
    'An AI that reads chest X-rays for signs of COVID-19 can support doctors in hospital, but it cannot replace their judgement.',
  '2410.12850':
    'Replacing some of the attention heads in a language model with a cheaper design saves memory on long texts and keeps the quality.',
};

/**
 * How often each demo paper is cited, by arXiv id: OpenAlex's counts on
 * 2026-12-25. arXiv, where a lookup finds these papers, does not count.
 */
export const PAPER_CITATIONS: Record<string, number> = {
  '2201.11903': 43300,
  '2403.18350': 19,
  '2106.02118': 55,
  '2410.12850': 6,
};

/** Which library holds which paper (papers/<arxivId>.json), and who added it. */
export const LIBRARY: { club: string; arxivId: string; addedBy: string }[] = [
  { club: 'beirut-ai-reading-club', arxivId: '2201.11903', addedBy: LAYLA },
  { club: 'beirut-ai-reading-club', arxivId: '2403.18350', addedBy: OMAR },
  { club: 'biomed-journal-club', arxivId: '2106.02118', addedBy: RANA },
  { club: 'aub-ai-lab', arxivId: '2410.12850', addedBy: ELIE },
];
