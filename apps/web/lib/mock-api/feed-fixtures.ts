/**
 * Demo data for posts, the paper catalog, reading lists and comments. Well-known
 * papers use their real public metadata; papers by Lebanese researchers are
 * fictional and match the people in fixtures.ts.
 */
import type {
  CollectionResponse,
  PaperCardResponse,
  PostCommentResponse,
  PostResponse,
  Topic,
} from '@repo/contracts';
import { id } from './fixtures';

const daysAgo = (d: number) =>
  new Date(Date.now() - d * 86_400_000).toISOString();
const person = (name: string, n?: number) => ({ id: n ? id(n) : null, name });

type Seed = Omit<
  PaperCardResponse,
  'postCount' | 'viewerCollectionIds' | 'workspaceCopies'
> & {
  abstract: string;
  citationCount: number | null;
};

export const feedPapers: Seed[] = [
  {
    id: id(801),
    title: 'Attention Is All You Need',
    takeaway:
      'A translation model built only from attention beats recurrent networks and trains far faster, the design behind every modern LLM.',
    authors: [
      person('Ashish Vaswani'),
      person('Noam Shazeer'),
      person('Niki Parmar'),
      person('Jakob Uszkoreit'),
      person('Llion Jones'),
    ],
    institutions: ['Google Brain', 'Google Research'],
    topic: 'machine-learning',
    subtopics: ['Transformers', 'Translation'],
    venue: 'NeurIPS',
    year: 2017,
    arxivId: '1706.03762',
    publishedAt: daysAgo(3),
    abstract:
      'Sequence transduction models were dominated by recurrent and convolutional networks. The Transformer relies only on attention, reaching better translation quality while training in parallel and much faster.',
    citationCount: 299_000,
  },
  {
    id: id(802),
    title: 'AraBERT: Transformer-based Model for Arabic Language Understanding',
    takeaway:
      'A BERT model pre-trained on Arabic text that set new results on Arabic sentiment, entity and question-answering benchmarks, built at AUB.',
    authors: [
      person('Wissam Antoun'),
      person('Fady Baly'),
      person('Hazem Hajj'),
    ],
    institutions: ['AUB'],
    topic: 'nlp',
    subtopics: ['Arabic', 'Pre-training'],
    venue: 'OSACT, LREC',
    year: 2020,
    arxivId: '2003.00104',
    publishedAt: daysAgo(1),
    abstract:
      'Arabic has a rich morphology and relatively few resources. AraBERT pre-trains BERT specifically on Arabic and improves on multilingual BERT across sentiment analysis, named entity recognition and question answering.',
    citationCount: 1400,
  },
  {
    id: id(803),
    title: 'Sea-surface warming along the Lebanese coast, 1982–2024',
    takeaway:
      'Forty years of satellite and buoy data show the Lebanese coast warming almost twice as fast as the global ocean average.',
    authors: [person('Karim Nassar', 2), person('Tarek Hamdan', 9)],
    institutions: ['CNRS-L', 'LU'],
    topic: 'climate',
    subtopics: ['Oceanography', 'Mediterranean'],
    venue: 'Preprint',
    year: 2025,
    arxivId: null,
    publishedAt: daysAgo(2),
    abstract:
      'We combine satellite sea-surface temperature with the Batroun coastal buoy to estimate warming trends along the Lebanese coast and compare them with basin and global averages.',
    citationCount: 12,
  },
  {
    id: id(804),
    title: 'Highly accurate protein structure prediction with AlphaFold',
    takeaway:
      'A neural network predicts a protein’s 3D shape from its amino-acid sequence with near-experimental accuracy.',
    authors: [
      person('John Jumper'),
      person('Richard Evans'),
      person('Alexander Pritzel'),
      person('Tim Green'),
    ],
    institutions: ['DeepMind'],
    topic: 'biology',
    subtopics: ['Proteins', 'Structure prediction'],
    venue: 'Nature',
    year: 2021,
    arxivId: null,
    publishedAt: daysAgo(6),
    abstract:
      'AlphaFold predicts protein structures from sequence, reaching accuracy competitive with experimental methods in the CASP14 assessment.',
    citationCount: 31_000,
  },
  {
    id: id(805),
    title: 'Denoising Diffusion Probabilistic Models',
    takeaway:
      'Teaching a network to remove noise step by step turns out to be a powerful way to generate high-quality images.',
    authors: [
      person('Jonathan Ho'),
      person('Ajay Jain'),
      person('Pieter Abbeel'),
    ],
    institutions: ['UC Berkeley'],
    topic: 'computer-vision',
    subtopics: ['Generative models', 'Diffusion'],
    venue: 'NeurIPS',
    year: 2020,
    arxivId: '2006.11239',
    publishedAt: daysAgo(9),
    abstract:
      'Diffusion probabilistic models, trained with a weighted variational bound, produce high-quality image samples.',
    citationCount: 18_000,
  },
  {
    id: id(806),
    title: 'Perovskite stability under Levantine summer conditions',
    takeaway:
      'Perovskite solar cells lose most of their efficiency within weeks of Lebanese summer heat unless they get a new protective layer.',
    authors: [person('Nour Abi Khalil', 7)],
    institutions: ['UOB'],
    topic: 'materials',
    subtopics: ['Solar cells', 'Durability'],
    venue: 'Preprint',
    year: 2026,
    arxivId: null,
    publishedAt: daysAgo(4),
    abstract:
      'We expose perovskite cells to outdoor conditions in Koura for one summer and test an encapsulation layer that slows degradation.',
    citationCount: 2,
  },
  {
    id: id(807),
    title: 'Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks',
    takeaway:
      'Letting a language model look things up in Wikipedia before answering makes it more accurate and easier to update.',
    authors: [
      person('Patrick Lewis'),
      person('Ethan Perez'),
      person('Aleksandra Piktus'),
    ],
    institutions: ['Meta AI', 'UCL'],
    topic: 'nlp',
    subtopics: ['Retrieval', 'Question answering'],
    venue: 'NeurIPS',
    year: 2020,
    arxivId: '2005.11401',
    publishedAt: daysAgo(12),
    abstract:
      'RAG combines a pre-trained sequence-to-sequence model with a dense retriever over Wikipedia, improving open-domain question answering.',
    citationCount: 7_200,
  },
  {
    id: id(808),
    title: 'Self-supervised segmentation of fetal ultrasound',
    takeaway:
      'A model learns to outline fetal anatomy from unlabeled scans, cutting the expert labels needed by 90 percent.',
    authors: [person('Rana Khoury', 3)],
    institutions: ['LAU'],
    topic: 'biology',
    subtopics: ['Medical imaging', 'Self-supervised'],
    venue: 'Preprint',
    year: 2026,
    arxivId: null,
    publishedAt: daysAgo(5),
    abstract:
      'We pre-train on unlabeled fetal ultrasound and fine-tune with few labels, matching fully supervised segmentation.',
    citationCount: null,
  },
  {
    id: id(809),
    title: 'Groundwater depletion in the Bekaa valley',
    takeaway:
      'Well records and satellite gravity data show the Bekaa aquifer dropping about a metre a year since 2010.',
    authors: [person('Tarek Hamdan', 9)],
    institutions: ['LU'],
    topic: 'climate',
    subtopics: ['Water resources', 'Hydrology'],
    venue: 'Preprint',
    year: 2025,
    arxivId: null,
    publishedAt: daysAgo(8),
    abstract:
      'Combining GRACE satellite data with municipal well logs, we estimate groundwater decline across the Bekaa valley.',
    citationCount: 5,
  },
  {
    id: id(810),
    title: 'Vaccination coverage in North Lebanon',
    takeaway:
      'Coverage gaps cluster in a handful of districts, and mobile clinics close most of them within a year.',
    authors: [person('Maya Fares', 5)],
    institutions: ['LU'],
    topic: 'public-health',
    subtopics: ['Epidemiology', 'Vaccination'],
    venue: 'Preprint',
    year: 2024,
    arxivId: null,
    publishedAt: daysAgo(15),
    abstract:
      'A district-level analysis of childhood vaccination coverage in North Lebanon and the effect of mobile clinics.',
    citationCount: 9,
  },
];

export const workspaceCopies: Record<
  string,
  PaperCardResponse['workspaceCopies']
> = {
  [id(801)]: [
    {
      workspaceSlug: 'beirut-ai-reading-club',
      workspaceName: 'Beirut AI Paper Reading Club',
      workspacePaperId: id(301),
    },
  ],
  [id(802)]: [
    {
      workspaceSlug: 'beirut-ai-reading-club',
      workspaceName: 'Beirut AI Paper Reading Club',
      workspacePaperId: id(302),
    },
  ],
  [id(805)]: [
    {
      workspaceSlug: 'beirut-ai-reading-club',
      workspaceName: 'Beirut AI Paper Reading Club',
      workspacePaperId: id(304),
    },
  ],
  [id(807)]: [
    {
      workspaceSlug: 'personal',
      workspaceName: 'Personal library',
      workspacePaperId: id(307),
    },
  ],
};

export const topics: Topic[] = [
  'machine-learning',
  'nlp',
  'computer-vision',
  'biology',
  'climate',
  'materials',
  'public-health',
].map((slug) => ({
  slug,
  name: slug,
  paperCount: feedPapers.filter((p) => p.topic === slug).length,
}));

// ---------------------------------------------------------------- reading lists

export const collections: Omit<CollectionResponse, 'paperCount' | 'preview'>[] =
  [
    {
      id: id(901),
      name: 'Reading list',
      description: null,
      isDefault: true,
      updatedAt: daysAgo(0),
    },
    {
      id: id(902),
      name: 'Arabic NLP',
      description: 'Everything on Arabic and its dialects.',
      isDefault: false,
      updatedAt: daysAgo(1),
    },
    {
      id: id(903),
      name: 'Thesis, chapter 2',
      description: 'Background for the related-work chapter.',
      isDefault: false,
      updatedAt: daysAgo(4),
    },
    {
      id: id(904),
      name: 'Weekend reads',
      description: null,
      isDefault: false,
      updatedAt: daysAgo(9),
    },
  ];

// collection id -> paper ids, most recent first
export const collectionPapers: Record<string, string[]> = {
  [id(901)]: [id(802), id(803), id(801), id(804)],
  [id(902)]: [id(802), id(807)],
  [id(903)]: [id(801), id(807), id(805)],
  [id(904)]: [id(804)],
};

// ---------------------------------------------------------------- posts

const user = (n: number, name: string, headline: string) => ({
  kind: 'USER' as const,
  id: id(n),
  name,
  headline,
});
const org = (n: number, name: string, shortName: string) => ({
  kind: 'ORGANIZATION' as const,
  id: id(n),
  name,
  shortName,
});

const layla = user(
  1,
  'Layla Haddad',
  'Associate Professor of Computer Science',
);
const karim = user(
  2,
  'Karim Nassar',
  'Senior researcher, climate and marine sciences',
);
const rana = user(
  3,
  'Rana Khoury',
  'Assistant Professor of Biomedical Engineering',
);
const elie = user(4, 'Elie Saad', 'PhD candidate in robotics');
const maya = user(5, 'Maya Fares', 'Lecturer in public health');
const omar = user(
  6,
  'Omar Itani',
  'Postdoctoral researcher in computational linguistics',
);
const nour = user(
  7,
  'Nour Abi Khalil',
  'Associate Professor of Materials Science',
);
const tarek = user(9, 'Tarek Hamdan', 'Hydrologist, water resources');

const club = {
  beirutAi: {
    slug: 'beirut-ai-reading-club',
    name: 'Beirut AI Paper Reading Club',
  },
  arabicNlp: { slug: 'arabic-nlp-circle', name: 'Arabic NLP Circle' },
  aubLab: { slug: 'aub-ai-lab', name: 'AUB AI & Data Science Lab' },
  medClimate: {
    slug: 'med-climate-group',
    name: 'Mediterranean Climate Reading Group',
  },
};

// Attachments are stored by reference and resolved by the routes, like the
// API would join them.
export type StoredAttachment =
  | { type: 'PAPER'; paperId: string }
  | { type: 'SESSION'; sessionId: string }
  | Extract<NonNullable<PostResponse['attachment']>, { type: 'ACHIEVEMENT' }>;

export type StoredPost = Omit<
  PostResponse,
  'attachment' | 'commentCount' | 'viewerHasSaved'
> & { attachment: StoredAttachment | null };

const base = {
  viewerReaction: null,
  workspace: null,
  visibility: 'PUBLIC' as const,
};

export const posts: StoredPost[] = [
  {
    ...base,
    id: id(1101),
    author: layla,
    category: 'DISCUSSION',
    body: 'Re-read AraBERT this week for our dialect benchmark. Five years on, it is still the baseline to beat on Levantine sentiment. The tokenisation section is worth a second look if you work on Arabic.',
    attachment: { type: 'PAPER', paperId: id(802) },
    reactions: { like: 48, congratulate: 0 },
    viewerReaction: 'LIKE',
    createdAt: daysAgo(0.1),
  },
  {
    ...base,
    id: id(1102),
    author: org(101, 'American University of Beirut', 'AUB'),
    category: 'ANNOUNCEMENT',
    body: 'Applications for the spring undergraduate research fellowship are open until 20 January. Fellows join a faculty lab for one semester with a monthly stipend. Students from every faculty can apply.',
    attachment: null,
    reactions: { like: 112, congratulate: 0 },
    createdAt: daysAgo(0.3),
  },
  {
    ...base,
    visibility: 'WORKSPACE',
    workspace: club.beirutAi,
    id: id(1103),
    author: layla,
    category: 'EVENT',
    body: 'Thursday we finish sections 3 and 4. Please bring one question about multi-head attention; we will start with those.',
    attachment: { type: 'SESSION', sessionId: id(401) },
    reactions: { like: 9, congratulate: 0 },
    createdAt: daysAgo(0.5),
  },
  {
    ...base,
    id: id(1104),
    author: karim,
    category: 'ACHIEVEMENT',
    body: 'Forty years of satellite and buoy records, now published. Thank you to Tarek and the CNRS-L marine team for three years of fieldwork.',
    attachment: {
      type: 'ACHIEVEMENT',
      achievement: {
        id: id(711),
        type: 'PUBLICATION',
        title: 'Sea-surface warming along the Lebanese coast, 1982–2024',
        year: 2026,
        status: 'VERIFIED',
        institution: 'CNRS-L',
      },
    },
    reactions: { like: 21, congratulate: 64 },
    viewerReaction: 'CONGRATULATE',
    createdAt: daysAgo(0.8),
  },
  {
    ...base,
    id: id(1105),
    author: omar,
    category: 'CALL_FOR_PAPERS',
    body: 'We are organising a one-day Levantine NLP workshop at AUB in March. Short papers (4 pages) on dialects, speech, code-switching or low-resource evaluation. Deadline 15 January; work in progress is welcome.',
    attachment: null,
    reactions: { like: 57, congratulate: 0 },
    createdAt: daysAgo(1),
  },
  {
    ...base,
    id: id(1106),
    author: rana,
    category: 'OPENING',
    body: 'Funded MSc position in my lab at LAU, starting September: self-supervised learning for fetal ultrasound. You need Python and some deep learning; medical background not required. Message me with a CV.',
    attachment: { type: 'PAPER', paperId: id(808) },
    reactions: { like: 73, congratulate: 0 },
    createdAt: daysAgo(1.4),
  },
  {
    ...base,
    visibility: 'WORKSPACE',
    workspace: club.arabicNlp,
    id: id(1107),
    author: omar,
    category: 'DISCUSSION',
    body: 'Draft of the dialect robustness section is in our library. Comments by Sunday please, especially on the evaluation table.',
    attachment: null,
    reactions: { like: 4, congratulate: 0 },
    createdAt: daysAgo(1.6),
  },
  {
    ...base,
    id: id(1108),
    author: elie,
    category: 'DISCUSSION',
    body: 'Section 3.2 finally clicked for me when I read the scaling by √dₖ as “keep the softmax from getting too confident too early”. Anyone have a good intuition for why eight heads and not four?',
    attachment: { type: 'PAPER', paperId: id(801) },
    reactions: { like: 36, congratulate: 0 },
    createdAt: daysAgo(2),
  },
  {
    ...base,
    id: id(1109),
    author: org(106, 'National Council for Scientific Research', 'CNRS-L'),
    category: 'ANNOUNCEMENT',
    body: 'The 2027 grant research programme is open to researchers at Lebanese universities. Two-year projects, with priority for water, energy and public health. Proposals are due 28 February.',
    attachment: null,
    reactions: { like: 94, congratulate: 0 },
    createdAt: daysAgo(2.5),
  },
  {
    ...base,
    id: id(1110),
    author: nour,
    category: 'ACHIEVEMENT',
    body: 'Our perovskite stability project got funded. Two years to find a coating that survives a Lebanese summer.',
    attachment: {
      type: 'ACHIEVEMENT',
      achievement: {
        id: id(712),
        type: 'GRANT',
        title: 'Heat-stable perovskite coatings for Levantine climates',
        year: 2026,
        status: 'VERIFIED',
        institution: 'UOB',
      },
    },
    reactions: { like: 18, congratulate: 41 },
    createdAt: daysAgo(3),
  },
  {
    ...base,
    visibility: 'WORKSPACE',
    workspace: club.medClimate,
    id: id(1111),
    author: karim,
    category: 'DISCUSSION',
    body: 'Members only: the raw buoy data for next session is in the shared folder.',
    attachment: null,
    reactions: { like: 6, congratulate: 0 },
    createdAt: daysAgo(3.2),
  },
  {
    ...base,
    id: id(1112),
    author: tarek,
    category: 'DISCUSSION',
    body: 'If you work anywhere near the Bekaa, the gravity data in this paper is the clearest picture we have of how fast the aquifer is dropping. Happy to share the well records with anyone who asks.',
    attachment: { type: 'PAPER', paperId: id(809) },
    reactions: { like: 29, congratulate: 0 },
    createdAt: daysAgo(4),
  },
  {
    ...base,
    visibility: 'WORKSPACE',
    workspace: club.aubLab,
    id: id(1113),
    author: layla,
    category: 'OPENING',
    body: 'One research assistant position in the lab for spring, 10 hours a week, data annotation and evaluation scripts. Lab members first; ask me before Friday.',
    attachment: null,
    reactions: { like: 3, congratulate: 0 },
    createdAt: daysAgo(4.5),
  },
  {
    ...base,
    id: id(1114),
    author: maya,
    category: 'DISCUSSION',
    body: 'Mobile clinics closed most of the coverage gap within a year. The hard part was the last three districts; I would love to hear from anyone who has worked there.',
    attachment: { type: 'PAPER', paperId: id(810) },
    reactions: { like: 15, congratulate: 0 },
    createdAt: daysAgo(6),
  },
  {
    ...base,
    id: id(1115),
    author: elie,
    category: 'DISCUSSION',
    body: 'A clear explanation of why denoising works so well for images. We are trying the same idea for robot motion planning.',
    attachment: { type: 'PAPER', paperId: id(805) },
    reactions: { like: 22, congratulate: 0 },
    createdAt: daysAgo(7),
  },
];

export const savedPostIds = new Set<string>([id(1105), id(1106)]);

// ---------------------------------------------------------------- comments

const commenter = (a: { id: string; name: string; headline: string }) => ({
  id: a.id,
  name: a.name,
  headline: a.headline,
});

export const postComments: Record<string, PostCommentResponse[]> = {
  [id(1108)]: [
    {
      id: id(1001),
      author: commenter(layla),
      body: 'Table 3 in the paper varies it: one head is clearly worse, and too many heads also hurts. Eight was a sweet spot for their model size, not a law.',
      createdAt: daysAgo(1.9),
      replies: [
        {
          id: id(1002),
          author: commenter(elie),
          body: 'That makes sense, thanks. So it scales with the model dimension.',
          createdAt: daysAgo(1.8),
        },
      ],
    },
    {
      id: id(1003),
      author: commenter(omar),
      body: 'Worth reading next to AraBERT: the morphology of Arabic makes the tokenisation choice matter much more than for English.',
      createdAt: daysAgo(1),
      replies: [],
    },
    {
      id: id(1004),
      author: commenter(rana),
      body: 'We are using the same encoder idea for ultrasound sequences. The positional encoding section (3.5) transfers surprisingly well to time series.',
      createdAt: daysAgo(0.4),
      replies: [],
    },
  ],
  [id(1104)]: [
    {
      id: id(1010),
      author: commenter(layla),
      body: 'Congratulations Karim, this is a landmark dataset for the region.',
      createdAt: daysAgo(0.6),
      replies: [],
    },
  ],
  [id(1101)]: [
    {
      id: id(1011),
      author: commenter(omar),
      body: 'Agreed. Did you try the v2 tokenizer? It helped us on Lebanese tweets.',
      createdAt: daysAgo(0.05),
      replies: [],
    },
  ],
};
