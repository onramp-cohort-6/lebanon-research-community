/**
 * Mock AI and personalisation endpoints: public paper summaries, plain-words
 * search, the weekly digest, recommendations and notifications. The real
 * versions call the model (summaries, digest) or the embedding index (search).
 */
import {
  aiModeSchema,
  paperSemanticSearchRequestSchema,
  type FeedDigestResponse,
  type NotificationListResponse,
  type PaperSemanticSearchResponse,
  type PaperSummaryResponse,
  type RecommendationListResponse,
} from '@repo/contracts';
import { ApiError } from '../api';
import * as db from './fixtures';
import * as feed from './feed-fixtures';
import { toCard } from './feed-routes';
import type { Handler } from './index';
import { parse } from './index';

const hoursAgo = (h: number) =>
  new Date(Date.now() - h * 3_600_000).toISOString();

function findPaper(paperId: string) {
  const p = feed.feedPapers.find((x) => x.id === paperId);
  if (!p) throw new ApiError(404, 'Paper not found.');
  return p;
}

type Seed = (typeof feed.feedPapers)[number];
const cite = (sectionNumber: string) => [
  { sectionNumber, paragraphId: `g${sectionNumber}` },
];

/** Generic, clearly-derived summaries for papers without hand-written ones. */
function genericBlocks(
  p: Seed,
  mode: PaperSummaryResponse['mode'],
): PaperSummaryResponse['blocks'] {
  switch (mode) {
    case 'PLAIN_ENGLISH':
      return [
        {
          heading: 'The short version',
          points: [{ text: p.takeaway, citations: cite('1') }],
        },
        {
          heading: 'Why someone would care',
          points: [
            {
              text: `It gives people working on ${p.subtopics.join(' and ').toLowerCase()} a result they can build on or compare against.`,
              citations: cite('5'),
            },
          ],
        },
      ];
    case 'TECHNICAL':
      return [
        {
          heading: 'Approach',
          points: [{ text: p.abstract, citations: cite('3') }],
        },
        {
          heading: 'Evaluation',
          points: [
            {
              text: `Reported in ${p.venue ?? 'a preprint'}${p.year ? ` (${p.year})` : ''}; see the results section for datasets and baselines.`,
              citations: cite('4'),
            },
          ],
        },
      ];
    case 'GAPS':
      return [
        {
          heading: 'Limits the authors state',
          points: [
            {
              text: 'The evaluation covers a limited set of settings; results outside them are not tested.',
              citations: cite('6'),
            },
          ],
        },
        {
          heading: 'Open questions',
          points: [
            {
              text: 'How the findings transfer to Lebanese or regional data is not addressed.',
              citations: cite('6'),
            },
          ],
        },
      ];
    default:
      return [
        {
          heading: 'In one sentence',
          points: [{ text: p.takeaway, citations: cite('1') }],
        },
        {
          heading: 'What they did',
          points: [{ text: p.abstract, citations: cite('3') }],
        },
      ];
  }
}

const STOP = new Set(
  'a an and are for from how in is it of on or the to what with about that this which i me my we our papers paper'.split(
    ' ',
  ),
);
const words = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !STOP.has(w));

/** Rough stand-in for embedding similarity: shared word stems, weighted by field. */
function semanticScore(p: Seed, q: string[]) {
  const fields: [string, number, string][] = [
    [p.title, 3, 'title'],
    [p.subtopics.join(' '), 3, 'topic'],
    [p.takeaway, 2, 'summary'],
    [p.abstract, 1, 'abstract'],
    [p.institutions.join(' '), 2, 'institution'],
  ];
  let score = 0;
  let best: { field: string; word: string; weight: number } | null = null;
  for (const [text, weight, field] of fields) {
    const ws = words(text);
    for (const w of q) {
      const hit = ws.find(
        (x) => x.startsWith(w.slice(0, 5)) || w.startsWith(x.slice(0, 5)),
      );
      if (hit) {
        score += weight;
        if (!best || weight > best.weight) best = { field, word: hit, weight };
      }
    }
  }
  return { score, best };
}

const digest: FeedDigestResponse['points'] = [
  {
    text: 'Arabic NLP is busy: AraBERT is back in discussion as a dialect baseline, and a Levantine NLP workshop at AUB is taking short papers until 15 January.',
    postIds: [db.id(1101), db.id(1105)],
  },
  {
    text: 'Two verified achievements from your network: a 40-year sea-surface warming record (CNRS-L) and a new grant for heat-stable perovskite coatings (UOB).',
    postIds: [db.id(1104), db.id(1110)],
  },
  {
    text: 'Funding and openings: CNRS-L’s 2027 grant call closes 28 February, and Rana Khoury is hiring a funded MSc student at LAU.',
    postIds: [db.id(1109), db.id(1106)],
  },
];

const notifications: NotificationListResponse['notifications'] = [
  {
    id: db.id(1201),
    kind: 'COMMENT',
    text: 'Omar Itani commented on a post you saved',
    href: `/posts/${db.id(1101)}`,
    read: false,
    createdAt: hoursAgo(1),
  },
  {
    id: db.id(1202),
    kind: 'JOIN_REQUEST',
    text: 'Sara Mansour asked to join Arabic NLP Circle',
    href: '/w/arabic-nlp-circle?tab=members',
    read: false,
    createdAt: hoursAgo(3),
  },
  {
    id: db.id(1203),
    kind: 'SESSION_REMINDER',
    text: 'Attention Is All You Need, sections 3–4 starts in 2 days',
    href: '/w/beirut-ai-reading-club',
    read: false,
    createdAt: hoursAgo(5),
  },
  {
    id: db.id(1204),
    kind: 'ACHIEVEMENT_VERIFIED',
    text: 'AUB verified your publication “Evaluating dialect robustness of Arabic language models”',
    href: '/achievements',
    read: true,
    createdAt: hoursAgo(26),
  },
  {
    id: db.id(1205),
    kind: 'CONNECTION',
    text: 'Layla Haddad accepted your connection request',
    href: `/community/${db.id(1)}`,
    read: true,
    createdAt: hoursAgo(50),
  },
];

export const aiRoutes: [string, string, Handler][] = [
  [
    'GET',
    '/papers/:id/ai/:mode',
    ({ params }): PaperSummaryResponse => {
      const p = findPaper(params.id ?? '');
      const mode = parse(aiModeSchema, params.mode);
      return {
        mode,
        cached: true,
        generatedAt: hoursAgo(20),
        blocks:
          p.id === db.id(801)
            ? db.attentionSummaries[mode]
            : genericBlocks(p, mode),
      };
    },
  ],

  [
    'POST',
    '/papers/semantic-search',
    ({ body }): PaperSemanticSearchResponse => {
      const { query } = parse(paperSemanticSearchRequestSchema, body);
      const q = words(query);
      const results = feed.feedPapers
        .map((p) => ({ p, ...semanticScore(p, q) }))
        .filter((r) => r.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 6)
        .map(({ p, best }) => ({
          paper: toCard(p),
          reason: best
            ? `Its ${best.field} is about “${best.word}”, close to what you described.`
            : 'Related to what you described.',
        }));
      return { results };
    },
  ],

  [
    'GET',
    '/me/recommendations',
    (): RecommendationListResponse => ({
      papers: [
        { id: 807, reason: 'Saved by 3 members of Arabic NLP Circle' },
        {
          id: 806,
          reason: 'Nour Abi Khalil, one of your connections, is an author',
        },
        { id: 804, reason: 'Similar to papers in your Reading list' },
      ].map(({ id, reason }) => ({
        paper: toCard(findPaper(db.id(id))),
        reason,
      })),
    }),
  ],

  [
    'GET',
    '/me/digest',
    (): FeedDigestResponse => ({
      generatedAt: hoursAgo(6),
      basedOnPostCount: 14,
      points: digest,
    }),
  ],

  [
    'GET',
    '/me/notifications',
    (): NotificationListResponse => {
      // A link into a club opens only for its members
      const mine = notifications.filter((n) => {
        const slug = /^\/w\/([^/?]+)/.exec(n.href)?.[1];
        return !slug || db.myWorkspaces.some((w) => w.slug === slug);
      });
      return {
        notifications: mine,
        unreadCount: mine.filter((n) => !n.read).length,
      };
    },
  ],

  [
    'PUT',
    '/me/notifications/read',
    () => {
      notifications.forEach((n) => (n.read = true));
      return { unreadCount: 0 };
    },
  ],
];
