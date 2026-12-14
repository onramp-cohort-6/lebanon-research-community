/**
 * Demo data for screens whose API endpoints are not built yet.
 * People are fictional; institutions and public papers are real so the demo
 * reads like the Lebanese research community it is built for.
 */
import type {
  AchievementResponse,
  ClubCardResponse,
  ClubDetailResponse,
  ClubSessionResponse,
  InstitutionSummary,
  MemberListResponse,
  PaperReaderResponse,
  PaperSummaryResponse,
  ResearcherProfileResponse,
  WorkspacePaperResponse,
  WorkspaceSummaryResponse,
} from '@repo/contracts';

export const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const daysFromNow = (days: number, hour = 18) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

// ---------------------------------------------------------------- institutions

export const institutions = {
  aub: { id: id(101), name: 'American University of Beirut', shortName: 'AUB' },
  lau: { id: id(102), name: 'Lebanese American University', shortName: 'LAU' },
  usj: { id: id(103), name: 'Université Saint-Joseph', shortName: 'USJ' },
  lu: { id: id(104), name: 'Lebanese University', shortName: 'LU' },
  uob: { id: id(105), name: 'University of Balamand', shortName: 'UOB' },
  cnrs: {
    id: id(106),
    name: 'National Council for Scientific Research',
    shortName: 'CNRS-L',
  },
} satisfies Record<string, InstitutionSummary>;

// ---------------------------------------------------------------- researchers

type Seed = Omit<
  ResearcherProfileResponse,
  'verifiedAchievementCount' | 'achievements' | 'connectionStatus'
> & { achievements: Omit<AchievementResponse, 'owner'>[] };

const ach = (
  n: number,
  type: AchievementResponse['type'],
  title: string,
  year: number,
  institution: InstitutionSummary | null,
  status: AchievementResponse['status'],
): Omit<AchievementResponse, 'owner'> => ({
  id: id(n),
  type,
  title,
  year,
  institution,
  status,
  proofUrl: `https://doi.org/10.0000/demo.${n}`,
  verifiedAt: status === 'VERIFIED' ? `${year}-11-02T09:00:00.000Z` : null,
  rejectionReason: null,
  unit: null,
  submittedAt:
    status === 'SELF_REPORTED' ? null : `${year}-10-01T09:00:00.000Z`,
});

const seeds: Seed[] = [
  {
    id: id(1),
    name: 'Layla Haddad',
    headline: 'Associate Professor of Computer Science',
    city: 'Beirut',
    isAbroad: false,
    primaryAffiliation: institutions.aub,
    fields: ['Natural language processing', 'Machine learning'],
    connectionCount: 214,
    bio: 'I work on language technology for Arabic dialects, with a focus on low-resource evaluation. I founded the Beirut AI Paper Reading Club in 2023.',
    orcid: '0000-0002-1825-0097',
    scholarUrl: 'https://scholar.google.com/',
    website: null,
    affiliations: [
      {
        institution: institutions.aub,
        role: 'Associate Professor',
        isPrimary: true,
      },
      {
        institution: institutions.cnrs,
        role: 'Research associate',
        isPrimary: false,
      },
    ],
    clubs: [
      {
        id: id(201),
        slug: 'beirut-ai-reading-club',
        name: 'Beirut AI Paper Reading Club',
      },
    ],
    achievements: [
      ach(
        501,
        'PUBLICATION',
        'Evaluating dialect robustness of Arabic language models',
        2026,
        institutions.aub,
        'VERIFIED',
      ),
      ach(
        502,
        'GRANT',
        'CNRS-L grant: Lebanese Arabic speech corpus',
        2025,
        institutions.cnrs,
        'VERIFIED',
      ),
      ach(
        503,
        'AWARD',
        'Best paper award, Arabic NLP workshop',
        2025,
        institutions.aub,
        'VERIFIED',
      ),
      ach(
        504,
        'DATASET',
        'LevantQA: a reading-comprehension dataset',
        2024,
        institutions.aub,
        'VERIFIED',
      ),
    ],
  },
  {
    id: id(2),
    name: 'Karim Nassar',
    headline: 'Senior researcher, climate and marine sciences',
    city: 'Batroun',
    isAbroad: false,
    primaryAffiliation: institutions.cnrs,
    fields: ['Climate science', 'Oceanography'],
    connectionCount: 132,
    bio: 'Coastal sea-level and temperature records for the Eastern Mediterranean.',
    orcid: null,
    scholarUrl: null,
    website: null,
    affiliations: [
      {
        institution: institutions.cnrs,
        role: 'Senior researcher',
        isPrimary: true,
      },
    ],
    clubs: [
      {
        id: id(203),
        slug: 'med-climate-group',
        name: 'Mediterranean Climate Reading Group',
      },
    ],
    achievements: [
      ach(
        511,
        'PUBLICATION',
        'Sea-surface warming along the Lebanese coast, 1982–2024',
        2025,
        institutions.cnrs,
        'VERIFIED',
      ),
      ach(
        512,
        'DATASET',
        'Batroun coastal buoy record',
        2024,
        institutions.cnrs,
        'VERIFIED',
      ),
      ach(
        513,
        'CONFERENCE',
        'Invited talk, Mediterranean climate forum',
        2026,
        null,
        'SELF_REPORTED',
      ),
    ],
  },
  {
    id: id(3),
    name: 'Rana Khoury',
    headline: 'Assistant Professor of Biomedical Engineering',
    city: 'Byblos',
    isAbroad: false,
    primaryAffiliation: institutions.lau,
    fields: ['Biomedical engineering', 'Medical imaging'],
    connectionCount: 98,
    bio: null,
    orcid: '0000-0001-5109-3700',
    scholarUrl: null,
    website: null,
    affiliations: [
      {
        institution: institutions.lau,
        role: 'Assistant Professor',
        isPrimary: true,
      },
    ],
    clubs: [
      {
        id: id(205),
        slug: 'biomed-journal-club',
        name: 'LAU Biomedical Journal Club',
      },
    ],
    achievements: [
      ach(
        521,
        'PATENT',
        'Low-cost ultrasound probe calibration method',
        2025,
        institutions.lau,
        'VERIFIED',
      ),
      ach(
        522,
        'PUBLICATION',
        'Self-supervised segmentation of fetal ultrasound',
        2026,
        institutions.lau,
        'PENDING',
      ),
    ],
  },
  {
    id: id(4),
    name: 'Elie Saad',
    headline: 'PhD candidate in robotics',
    city: 'Beirut',
    isAbroad: false,
    primaryAffiliation: institutions.usj,
    fields: ['Robotics', 'Machine learning'],
    connectionCount: 61,
    bio: null,
    orcid: null,
    scholarUrl: null,
    website: null,
    affiliations: [
      { institution: institutions.usj, role: 'PhD candidate', isPrimary: true },
    ],
    clubs: [
      {
        id: id(201),
        slug: 'beirut-ai-reading-club',
        name: 'Beirut AI Paper Reading Club',
      },
    ],
    achievements: [
      ach(
        531,
        'CONFERENCE',
        'Poster, robot learning summer school',
        2026,
        institutions.usj,
        'VERIFIED',
      ),
    ],
  },
  {
    id: id(5),
    name: 'Maya Fares',
    headline: 'Lecturer in public health',
    city: 'Hadath',
    isAbroad: false,
    primaryAffiliation: institutions.lu,
    fields: ['Public health', 'Epidemiology'],
    connectionCount: 77,
    bio: null,
    orcid: null,
    scholarUrl: null,
    website: null,
    affiliations: [
      { institution: institutions.lu, role: 'Lecturer', isPrimary: true },
    ],
    clubs: [
      {
        id: id(206),
        slug: 'public-health-evidence',
        name: 'Public Health Evidence Club',
      },
    ],
    achievements: [
      ach(
        541,
        'GRANT',
        'Primary-care cholera preparedness study',
        2025,
        institutions.lu,
        'VERIFIED',
      ),
      ach(
        542,
        'PUBLICATION',
        'Vaccination coverage in North Lebanon',
        2024,
        institutions.lu,
        'VERIFIED',
      ),
    ],
  },
  {
    id: id(6),
    name: 'Omar Itani',
    headline: 'Postdoctoral researcher in computational linguistics',
    city: 'Montréal',
    isAbroad: true,
    primaryAffiliation: null,
    fields: ['Natural language processing'],
    connectionCount: 143,
    bio: 'AUB alumnus, now working on speech recognition for code-switched Arabic and French.',
    orcid: null,
    scholarUrl: null,
    website: null,
    affiliations: [],
    clubs: [
      { id: id(202), slug: 'arabic-nlp-circle', name: 'Arabic NLP Circle' },
    ],
    achievements: [
      ach(
        551,
        'PUBLICATION',
        'Code-switching in Lebanese speech recognition',
        2026,
        null,
        'SELF_REPORTED',
      ),
    ],
  },
  {
    id: id(7),
    name: 'Nour Abi Khalil',
    headline: 'Associate Professor of Materials Science',
    city: 'Koura',
    isAbroad: false,
    primaryAffiliation: institutions.uob,
    fields: ['Materials science', 'Renewable energy'],
    connectionCount: 88,
    bio: null,
    orcid: null,
    scholarUrl: null,
    website: null,
    affiliations: [
      {
        institution: institutions.uob,
        role: 'Associate Professor',
        isPrimary: true,
      },
    ],
    clubs: [],
    achievements: [
      ach(
        561,
        'PUBLICATION',
        'Perovskite stability under Levantine summer conditions',
        2026,
        institutions.uob,
        'VERIFIED',
      ),
      ach(
        562,
        'GRANT',
        'Solar materials testbed',
        2025,
        institutions.uob,
        'VERIFIED',
      ),
      ach(
        563,
        'AWARD',
        'Young researcher award',
        2024,
        institutions.cnrs,
        'VERIFIED',
      ),
    ],
  },
  {
    id: id(8),
    name: 'Hiba Zein',
    headline: 'Research fellow in cognitive neuroscience',
    city: 'London',
    isAbroad: true,
    primaryAffiliation: null,
    fields: ['Neuroscience'],
    connectionCount: 54,
    bio: null,
    orcid: null,
    scholarUrl: null,
    website: null,
    affiliations: [],
    clubs: [],
    achievements: [],
  },
  {
    id: id(9),
    name: 'Tarek Hamdan',
    headline: 'Hydrologist, water resources',
    city: 'Zahle',
    isAbroad: false,
    primaryAffiliation: institutions.lu,
    fields: ['Water resources', 'Climate science'],
    connectionCount: 46,
    bio: null,
    orcid: null,
    scholarUrl: null,
    website: null,
    affiliations: [
      { institution: institutions.lu, role: 'Researcher', isPrimary: true },
    ],
    clubs: [
      {
        id: id(203),
        slug: 'med-climate-group',
        name: 'Mediterranean Climate Reading Group',
      },
    ],
    achievements: [
      ach(
        571,
        'PUBLICATION',
        'Groundwater depletion in the Bekaa valley',
        2025,
        institutions.lu,
        'PENDING',
      ),
    ],
  },
];

export const researchers: ResearcherProfileResponse[] = seeds.map((s) => ({
  ...s,
  achievements: s.achievements.map((a) => ({
    ...a,
    owner: { id: s.id, name: s.name },
  })),
  verifiedAchievementCount: s.achievements.filter(
    (a) => a.status === 'VERIFIED',
  ).length,
  connectionStatus:
    s.id === id(1) ? 'CONNECTED' : s.id === id(6) ? 'PENDING_RECEIVED' : 'NONE',
}));

// ---------------------------------------------------------------- clubs

export const PLATFORM_AVERAGE = 4.1;
const CONFIDENCE_WEIGHT = 10;

export function bayesianScore(count: number, average: number | null) {
  if (count === 0 || average === null) return PLATFORM_AVERAGE;
  const v = count;
  const m = CONFIDENCE_WEIGHT;
  return (v / (v + m)) * average + (m / (v + m)) * PLATFORM_AVERAGE;
}

type ClubSeed = Omit<ClubCardResponse, 'score'> &
  Pick<
    ClubDetailResponse,
    | 'founder'
    | 'institution'
    | 'subScores'
    | 'myRole'
    | 'hasPendingJoinRequest'
    | 'myRating'
  >;

const clubSeeds: ClubSeed[] = [
  {
    id: id(201),
    slug: 'beirut-ai-reading-club',
    name: 'Beirut AI Paper Reading Club',
    kind: 'CLUB',
    description:
      'One landmark or recent machine-learning paper every week, read closely. Students welcome; we start each session with a plain-English walkthrough.',
    subtopics: ['Machine learning', 'Natural language processing'],
    city: 'Beirut',
    cadence: 'Weekly, Thursdays',
    joinPolicy: 'APPROVAL_REQUIRED',
    memberCount: 42,
    ratingCount: 25,
    ratingAverage: 4.8,
    founder: { id: id(1), name: 'Layla Haddad' },
    institution: null,
    subScores: { clarity: 4.9, activity: 4.8, mentorship: 4.6 },
    myRole: 'MODERATOR',
    hasPendingJoinRequest: false,
    myRating: 5,
  },
  {
    id: id(202),
    slug: 'arabic-nlp-circle',
    name: 'Arabic NLP Circle',
    kind: 'CLUB',
    description:
      'Researchers in Lebanon and abroad working on Arabic and its dialects. Monthly online sessions, alternating between published work and members’ drafts.',
    subtopics: ['Natural language processing'],
    city: null,
    cadence: 'Monthly',
    joinPolicy: 'OPEN',
    memberCount: 18,
    ratingCount: 1,
    ratingAverage: 5,
    founder: { id: id(1), name: 'Layla Haddad' },
    institution: null,
    subScores: { clarity: null, activity: null, mentorship: null },
    myRole: 'ADMIN',
    hasPendingJoinRequest: false,
    myRating: null,
  },
  {
    id: id(203),
    slug: 'med-climate-group',
    name: 'Mediterranean Climate Reading Group',
    kind: 'CLUB',
    description:
      'Climate, ocean and water papers with a Levant focus. Every second session hosts a guest from CNRS-L or a regional university.',
    subtopics: ['Climate science', 'Water resources'],
    city: 'Batroun',
    cadence: 'Every two weeks',
    joinPolicy: 'APPROVAL_REQUIRED',
    memberCount: 27,
    ratingCount: 14,
    ratingAverage: 4.5,
    founder: { id: id(2), name: 'Karim Nassar' },
    institution: null,
    subScores: { clarity: 4.4, activity: 4.6, mentorship: 4.3 },
    myRole: null,
    hasPendingJoinRequest: false,
    myRating: null,
  },
  {
    id: id(204),
    slug: 'aub-ai-lab',
    name: 'AUB AI & Data Science Lab',
    kind: 'LAB',
    description:
      'Research lab at the American University of Beirut. Drafts and internal papers stay private to lab members.',
    subtopics: ['Machine learning', 'Natural language processing'],
    city: 'Beirut',
    cadence: 'Weekly lab meeting',
    joinPolicy: 'INVITE_ONLY',
    memberCount: 16,
    ratingCount: 8,
    ratingAverage: 4.4,
    founder: { id: id(1), name: 'Layla Haddad' },
    institution: 'American University of Beirut',
    subScores: { clarity: 4.3, activity: 4.5, mentorship: 4.4 },
    myRole: 'MEMBER',
    hasPendingJoinRequest: false,
    myRating: null,
  },
  {
    id: id(205),
    slug: 'biomed-journal-club',
    name: 'LAU Biomedical Journal Club',
    kind: 'CLUB',
    description:
      'Imaging, devices and clinical machine learning. Graduate students present; faculty respond.',
    subtopics: ['Biomedical engineering', 'Medical imaging'],
    city: 'Byblos',
    cadence: 'Weekly, Tuesdays',
    joinPolicy: 'APPROVAL_REQUIRED',
    memberCount: 23,
    ratingCount: 19,
    ratingAverage: 4.2,
    founder: { id: id(3), name: 'Rana Khoury' },
    institution: null,
    subScores: { clarity: 4.1, activity: 4.4, mentorship: 4.0 },
    myRole: null,
    hasPendingJoinRequest: true,
    myRating: null,
  },
  {
    id: id(206),
    slug: 'public-health-evidence',
    name: 'Public Health Evidence Club',
    kind: 'CLUB',
    description:
      'Reading systematic reviews and field studies relevant to public health in Lebanon. New this term.',
    subtopics: ['Public health', 'Epidemiology'],
    city: 'Hadath',
    cadence: 'Monthly',
    joinPolicy: 'OPEN',
    memberCount: 9,
    ratingCount: 0,
    ratingAverage: null,
    founder: { id: id(5), name: 'Maya Fares' },
    institution: null,
    subScores: { clarity: null, activity: null, mentorship: null },
    myRole: null,
    hasPendingJoinRequest: false,
    myRating: null,
  },
];

export const clubs: ClubDetailResponse[] = clubSeeds.map((c) => ({
  ...c,
  score: bayesianScore(c.ratingCount, c.ratingAverage),
  rateBlockedReason:
    c.myRole === null ? 'NOT_MEMBER' : c.myRole === 'ADMIN' ? 'IS_ADMIN' : null,
}));

export const myWorkspaces: WorkspaceSummaryResponse[] = [
  {
    id: id(200),
    slug: 'personal',
    name: 'Personal library',
    kind: 'PERSONAL',
    role: 'ADMIN',
  },
  {
    id: id(201),
    slug: 'beirut-ai-reading-club',
    name: 'Beirut AI Paper Reading Club',
    kind: 'CLUB',
    role: 'MODERATOR',
  },
  {
    id: id(202),
    slug: 'arabic-nlp-circle',
    name: 'Arabic NLP Circle',
    kind: 'CLUB',
    role: 'ADMIN',
  },
  {
    id: id(204),
    slug: 'aub-ai-lab',
    name: 'AUB AI & Data Science Lab',
    kind: 'LAB',
    role: 'MEMBER',
  },
];

const ws = (n: number) => {
  const w = myWorkspaces.find((x) => x.id === id(n));
  if (!w) throw new Error(`fixture workspace ${n} missing`);
  return { id: w.id, slug: w.slug, name: w.name };
};

// ---------------------------------------------------------------- papers

const indexed = (total: number) => ({
  status: 'INDEXED' as const,
  indexedChunks: total,
  totalChunks: total,
  failureReason: null,
});

export const papers: WorkspacePaperResponse[] = [
  {
    id: id(301),
    workspace: ws(201),
    title: 'Attention Is All You Need',
    authors: [
      'Ashish Vaswani',
      'Noam Shazeer',
      'Niki Parmar',
      'Jakob Uszkoreit',
      'Llion Jones',
      'Aidan N. Gomez',
      'Łukasz Kaiser',
      'Illia Polosukhin',
    ],
    venue: 'NeurIPS',
    year: 2017,
    doi: null,
    arxivId: '1706.03762',
    isDraft: false,
    index: indexed(64),
    ratingAverage: 4.9,
    noteCount: 12,
    collections: ['Foundations'],
    addedBy: { id: id(1), name: 'Layla Haddad' },
    addedAt: '2026-10-02T10:00:00.000Z',
  },
  {
    id: id(302),
    workspace: ws(201),
    title: 'AraBERT: Transformer-based Model for Arabic Language Understanding',
    authors: ['Wissam Antoun', 'Fady Baly', 'Hazem Hajj'],
    venue: 'OSACT Workshop, LREC',
    year: 2020,
    doi: null,
    arxivId: '2003.00104',
    isDraft: false,
    index: {
      status: 'INDEXING',
      indexedChunks: 38,
      totalChunks: 112,
      failureReason: null,
    },
    ratingAverage: null,
    noteCount: 0,
    collections: ['Arabic NLP'],
    addedBy: { id: id(4), name: 'Elie Saad' },
    addedAt: '2026-12-04T08:30:00.000Z',
  },
  {
    id: id(303),
    workspace: ws(201),
    title:
      'BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding',
    authors: [
      'Jacob Devlin',
      'Ming-Wei Chang',
      'Kenton Lee',
      'Kristina Toutanova',
    ],
    venue: 'NAACL',
    year: 2019,
    doi: '10.18653/v1/N19-1423',
    arxivId: '1810.04805',
    isDraft: false,
    index: indexed(81),
    ratingAverage: 4.6,
    noteCount: 7,
    collections: ['Foundations'],
    addedBy: { id: id(1), name: 'Layla Haddad' },
    addedAt: '2026-10-09T10:00:00.000Z',
  },
  {
    id: id(304),
    workspace: ws(201),
    title: 'Denoising Diffusion Probabilistic Models',
    authors: ['Jonathan Ho', 'Ajay Jain', 'Pieter Abbeel'],
    venue: 'NeurIPS',
    year: 2020,
    doi: null,
    arxivId: '2006.11239',
    isDraft: false,
    index: indexed(58),
    ratingAverage: 4.3,
    noteCount: 3,
    collections: ['Generative models'],
    addedBy: { id: id(4), name: 'Elie Saad' },
    addedAt: '2026-11-13T10:00:00.000Z',
  },
  {
    id: id(305),
    workspace: ws(204),
    title: 'Dialect identification for Lebanese Arabic with limited labels',
    authors: ['Layla Haddad', 'Elie Saad'],
    venue: null,
    year: null,
    doi: null,
    arxivId: null,
    isDraft: true,
    index: {
      status: 'FAILED',
      indexedChunks: 0,
      totalChunks: null,
      failureReason: 'The PDF is a scanned image with no text layer.',
    },
    ratingAverage: null,
    noteCount: 2,
    collections: ['Drafts'],
    addedBy: { id: id(1), name: 'Layla Haddad' },
    addedAt: '2026-12-01T15:00:00.000Z',
  },
  {
    id: id(306),
    workspace: ws(204),
    title: 'Evaluating dialect robustness of Arabic language models',
    authors: ['Layla Haddad', 'Omar Itani'],
    venue: 'Under review',
    year: 2026,
    doi: null,
    arxivId: null,
    isDraft: true,
    index: indexed(47),
    ratingAverage: null,
    noteCount: 9,
    collections: ['Drafts'],
    addedBy: { id: id(1), name: 'Layla Haddad' },
    addedAt: '2026-11-20T15:00:00.000Z',
  },
  {
    id: id(307),
    workspace: ws(200),
    title: 'Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks',
    authors: ['Patrick Lewis', 'Ethan Perez', 'Aleksandra Piktus', 'et al.'],
    venue: 'NeurIPS',
    year: 2020,
    doi: null,
    arxivId: '2005.11401',
    isDraft: false,
    index: indexed(52),
    ratingAverage: null,
    noteCount: 1,
    collections: [],
    addedBy: { id: id(1), name: 'Layla Haddad' },
    addedAt: '2026-11-28T15:00:00.000Z',
  },
];

// Paraphrased reading text for the demo paper (not the original wording)
export const attentionText: Omit<PaperReaderResponse, 'paper'> = {
  abstract:
    'Sequence transduction models were dominated by recurrent and convolutional networks with an encoder and a decoder linked by attention. The authors propose the Transformer, which drops recurrence and convolution entirely and relies only on attention. On two machine-translation benchmarks it reaches better quality while training far faster and in parallel.',
  sections: [
    {
      number: '1',
      heading: 'Introduction',
      paragraphs: [
        {
          id: 'p1-1',
          text: 'Recurrent models process tokens one position at a time, so computation within a training example cannot be parallelised. This becomes a bottleneck for long sequences, where memory limits batching across examples.',
        },
        {
          id: 'p1-2',
          text: 'Attention lets a model relate positions regardless of their distance. The paper asks whether attention alone, without recurrence, is enough to model sequences well.',
        },
      ],
    },
    {
      number: '3.1',
      heading: 'Encoder and decoder stacks',
      paragraphs: [
        {
          id: 'p3-1-1',
          text: 'The encoder is a stack of six identical layers. Each layer has a multi-head self-attention sub-layer and a position-wise feed-forward sub-layer, each wrapped in a residual connection followed by layer normalisation.',
        },
        {
          id: 'p3-1-2',
          text: 'The decoder adds a third sub-layer that attends over the encoder output, and masks its own self-attention so a position cannot look at later positions.',
        },
      ],
    },
    {
      number: '3.2',
      heading: 'Attention',
      paragraphs: [
        {
          id: 'p3-2-1',
          text: 'Scaled dot-product attention compares a query with every key, divides the scores by the square root of the key dimension, applies a softmax and returns a weighted sum of the values. The scaling keeps the softmax from saturating when dimensions are large.',
        },
        {
          id: 'p3-2-2',
          text: 'Multi-head attention runs several attention functions in parallel on learned projections of the queries, keys and values, then concatenates the results. The base model uses eight heads, which lets it attend to different kinds of relationships at once.',
        },
      ],
    },
    {
      number: '3.5',
      heading: 'Positional encoding',
      paragraphs: [
        {
          id: 'p3-5-1',
          text: 'Because the model has no recurrence, it needs another way to know token order. Sine and cosine functions of different frequencies are added to the input embeddings so that relative positions can be learned easily.',
        },
      ],
    },
    {
      number: '4',
      heading: 'Why self-attention',
      paragraphs: [
        {
          id: 'p4-1',
          text: 'A self-attention layer connects all positions with a constant number of sequential operations, while a recurrent layer needs a number proportional to sequence length. Shorter paths between distant positions make long-range dependencies easier to learn.',
        },
      ],
    },
    {
      number: '6',
      heading: 'Results',
      paragraphs: [
        {
          id: 'p6-1',
          text: 'On English-to-German translation the large model improves on the best previous results, including ensembles, by more than two BLEU points. On English-to-French it sets a new single-model state of the art after 3.5 days of training on eight GPUs.',
        },
        {
          id: 'p6-2',
          text: 'The model also transfers to English constituency parsing with little task-specific tuning, which suggests the architecture generalises beyond translation.',
        },
      ],
    },
    {
      number: '7',
      heading: 'Conclusion',
      paragraphs: [
        {
          id: 'p7-1',
          text: 'The authors plan to apply attention-only models to other modalities such as images, audio and video, and to study local, restricted attention for very large inputs.',
        },
      ],
    },
  ],
};

export function genericText(
  paper: WorkspacePaperResponse,
): Omit<PaperReaderResponse, 'paper'> {
  return {
    abstract: `Extracted text for “${paper.title}”. The demo data only includes full text for “Attention Is All You Need”.`,
    sections: [
      {
        number: '1',
        heading: 'Introduction',
        paragraphs: [
          {
            id: 'g1',
            text: 'The introduction states the problem, why existing approaches fall short and what this paper contributes.',
          },
        ],
      },
      {
        number: '3',
        heading: 'Method',
        paragraphs: [
          {
            id: 'g3',
            text: 'The method section describes the model, the training objective and the data used.',
          },
        ],
      },
      {
        number: '5',
        heading: 'Results',
        paragraphs: [
          {
            id: 'g5',
            text: 'The results compare the method with strong baselines on standard benchmarks.',
          },
        ],
      },
    ],
  };
}

const c = (sectionNumber: string, paragraphId: string) => ({
  sectionNumber,
  paragraphId,
});

export const attentionSummaries: Record<
  PaperSummaryResponse['mode'],
  PaperSummaryResponse['blocks']
> = {
  SUMMARY: [
    {
      heading: 'Problem',
      points: [
        {
          text: 'Recurrent models process tokens one after another, which blocks parallel training and makes long sequences slow.',
          citations: [c('1', 'p1-1')],
        },
      ],
    },
    {
      heading: 'Method',
      points: [
        {
          text: 'The Transformer replaces recurrence with stacked self-attention and feed-forward layers in an encoder–decoder design.',
          citations: [c('3.1', 'p3-1-1')],
        },
        {
          text: 'Multi-head scaled dot-product attention lets each position attend to every other position through several learned projections.',
          citations: [c('3.2', 'p3-2-1'), c('3.2', 'p3-2-2')],
        },
      ],
    },
    {
      heading: 'Key results',
      points: [
        {
          text: 'State-of-the-art translation quality on English–German and English–French, at a fraction of the training cost.',
          citations: [c('6', 'p6-1')],
        },
      ],
    },
    {
      heading: 'Why it matters',
      points: [
        {
          text: 'Attention-only models train in parallel and handle long-range dependencies well, which made later large language models practical.',
          citations: [c('4', 'p4-1')],
        },
      ],
    },
  ],
  PLAIN_ENGLISH: [
    {
      heading: 'What to know first',
      points: [
        {
          text: 'A translation model reads a sentence and writes it in another language. Older models read word by word, like a person reading aloud.',
          citations: [c('1', 'p1-1')],
        },
      ],
    },
    {
      heading: 'The idea',
      points: [
        {
          text: 'This paper lets the model look at all the words at once and decide which ones matter for each other. That “looking” is called attention.',
          citations: [c('3.2', 'p3-2-1')],
        },
        {
          text: 'Since nothing is read in order, the model is told each word’s position with a simple wave pattern.',
          citations: [c('3.5', 'p3-5-1')],
        },
      ],
    },
    {
      heading: 'Why people cared',
      points: [
        {
          text: 'It translated better than earlier systems and trained much faster, because computers could work on all the words in parallel.',
          citations: [c('6', 'p6-1')],
        },
      ],
    },
  ],
  TECHNICAL: [
    {
      heading: 'Architecture',
      points: [
        {
          text: 'Six encoder and six decoder layers; each sub-layer uses a residual connection followed by layer normalisation.',
          citations: [c('3.1', 'p3-1-1')],
        },
        {
          text: 'Attention scores are scaled by 1/√dₖ; the base model uses eight heads.',
          citations: [c('3.2', 'p3-2-1'), c('3.2', 'p3-2-2')],
        },
      ],
    },
    {
      heading: 'Training and evaluation',
      points: [
        {
          text: 'English–French model trained for 3.5 days on eight GPUs; evaluated with BLEU on standard WMT benchmarks.',
          citations: [c('6', 'p6-1')],
        },
      ],
    },
    {
      heading: 'Strengths and limitations',
      points: [
        {
          text: 'Constant path length between positions eases learning of long-range dependencies.',
          citations: [c('4', 'p4-1')],
        },
        {
          text: 'The authors flag very long inputs as future work, proposing restricted local attention.',
          citations: [c('7', 'p7-1')],
        },
      ],
    },
  ],
  GAPS: [
    {
      heading: 'Limitations the authors state',
      points: [
        {
          text: 'Full attention over very long inputs is costly; local or restricted attention is left for future work.',
          citations: [c('7', 'p7-1')],
        },
      ],
    },
    {
      heading: 'Open questions',
      points: [
        {
          text: 'Results cover translation and parsing only; other modalities such as images and audio are untested here.',
          citations: [c('7', 'p7-1'), c('6', 'p6-2')],
        },
        {
          text: 'Positional encodings are fixed sinusoids; whether learned encodings generalise better to longer sequences is not settled.',
          citations: [c('3.5', 'p3-5-1')],
        },
      ],
    },
  ],
};

// ---------------------------------------------------------------- sessions

export const sessions: ClubSessionResponse[] = [
  {
    id: id(401),
    title: 'Attention Is All You Need, sections 3–4',
    startsAt: daysFromNow(2),
    location: 'AUB, Bechtel 314',
    meetingUrl: null,
    host: { id: id(1), name: 'Layla Haddad' },
    focusPaper: { id: id(301), title: 'Attention Is All You Need' },
    workspace: ws(201),
  },
  {
    id: id(402),
    title: 'Members’ drafts: dialect robustness',
    startsAt: daysFromNow(6, 17),
    location: 'Online',
    meetingUrl: 'https://meet.example.com/arabic-nlp',
    host: { id: id(6), name: 'Omar Itani' },
    focusPaper: null,
    workspace: ws(202),
  },
  {
    id: id(403),
    title: 'Lab meeting: evaluation plan',
    startsAt: daysFromNow(3, 10),
    location: 'AUB, Van Dyck 201',
    meetingUrl: null,
    host: { id: id(1), name: 'Layla Haddad' },
    focusPaper: {
      id: id(306),
      title: 'Evaluating dialect robustness of Arabic language models',
    },
    workspace: ws(204),
  },
];

// ---------------------------------------------------------------- members

const member = (
  n: number,
  role: MemberListResponse['members'][number]['role'],
  joinedAt: string,
) => {
  const r = researchers.find((x) => x.id === id(n));
  if (!r) throw new Error(`fixture researcher ${n} missing`);
  return {
    user: { id: r.id, name: r.name, headline: r.headline },
    role,
    joinedAt,
  };
};

export const members: Record<string, MemberListResponse> = {
  [id(201)]: {
    members: [
      member(1, 'ADMIN', '2023-02-01T00:00:00.000Z'),
      member(4, 'MODERATOR', '2023-03-11T00:00:00.000Z'),
      member(6, 'MEMBER', '2024-01-20T00:00:00.000Z'),
      member(3, 'MEMBER', '2024-05-02T00:00:00.000Z'),
      member(8, 'MEMBER', '2025-09-14T00:00:00.000Z'),
    ],
    joinRequests: [],
  },
  [id(202)]: {
    members: [
      member(1, 'ADMIN', '2024-06-01T00:00:00.000Z'),
      member(6, 'MODERATOR', '2024-06-03T00:00:00.000Z'),
    ],
    joinRequests: [
      {
        id: id(601),
        user: {
          id: id(9),
          name: 'Tarek Hamdan',
          headline: 'Hydrologist, water resources',
        },
        message:
          'I am starting a project on Arabic water-policy documents and would like to learn the tooling.',
        verifiedAchievementCount: 0,
        mutualConnectionCount: 3,
        createdAt: daysFromNow(-1, 9),
      },
      {
        id: id(602),
        user: {
          id: id(7),
          name: 'Nour Abi Khalil',
          headline: 'Associate Professor of Materials Science',
        },
        message: null,
        verifiedAchievementCount: 3,
        mutualConnectionCount: 8,
        createdAt: daysFromNow(-3, 9),
      },
    ],
  },
  [id(204)]: {
    members: [
      member(1, 'ADMIN', '2022-09-01T00:00:00.000Z'),
      member(4, 'MEMBER', '2023-09-01T00:00:00.000Z'),
    ],
    joinRequests: [],
  },
  [id(200)]: { members: [], joinRequests: [] },
};

// ---------------------------------------------------------------- achievements

export const myAchievements: AchievementResponse[] = [
  {
    ...ach(
      701,
      'PUBLICATION',
      'Evaluating dialect robustness of Arabic language models',
      2026,
      institutions.aub,
      'VERIFIED',
    ),
    owner: { id: id(0), name: 'You' },
  },
  {
    ...ach(
      702,
      'GRANT',
      'CNRS-L grant: Lebanese Arabic speech corpus',
      2025,
      institutions.cnrs,
      'PENDING',
    ),
    owner: { id: id(0), name: 'You' },
  },
  {
    ...ach(
      703,
      'CONFERENCE',
      'Keynote, Levant AI Day',
      2026,
      null,
      'SELF_REPORTED',
    ),
    owner: { id: id(0), name: 'You' },
  },
  {
    ...ach(
      704,
      'AWARD',
      'Teaching excellence award',
      2024,
      institutions.lau,
      'REJECTED',
    ),
    rejectionReason:
      'We could not match this award to LAU records. Attach the award letter and resubmit.',
    owner: { id: id(0), name: 'You' },
  },
];
