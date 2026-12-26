/**
 * Demo papers for the public catalog. Well-known papers use their real public
 * metadata; papers by Lebanese researchers are fictional.
 */
import type { PaperCardResponse } from '@repo/contracts';

const daysAgo = (d: number) =>
  new Date(Date.now() - d * 86_400_000).toISOString();
const person = (name: string) => ({ id: null, name });
const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

type Seed = Omit<
  PaperCardResponse,
  'takeaway' | 'topic' | 'viewerCollectionIds' | 'workspaceCopies'
> & {
  takeaway: string;
  topic: string;
  publishedAt: string; // orders the mock list only
  abstract: string;
  citationCount: number | null;
};

export const catalogPapers: Seed[] = [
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
    authors: [person('Karim Nassar'), person('Tarek Hamdan')],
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
    authors: [person('Nour Abi Khalil')],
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
    authors: [person('Rana Khoury')],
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
    authors: [person('Tarek Hamdan')],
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
    authors: [person('Maya Fares')],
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
