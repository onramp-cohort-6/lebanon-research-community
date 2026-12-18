/**
 * Mock LLM tools: writing help and tag suggestions, session prep, CV
 * extraction, key terms, collaborator matches, library-wide questions and
 * usage. Outputs are canned or built from fixture fields; the real versions
 * call the model and store results in the AI tables described in docs/DATABASE_DESIGN.md.
 */
import {
  achievementExtractRequestSchema,
  libraryAskRequestSchema,
  postAssistRequestSchema,
  postTagSuggestionRequestSchema,
  type AchievementExtractResponse,
  type AiUsageResponse,
  type CollaboratorSuggestionListResponse,
  type KeyTermListResponse,
  type LibraryAskResponse,
  type PostAssistResponse,
  type PostCategory,
  type PostTagSuggestionResponse,
  type SessionPrepResponse,
} from '@repo/contracts';
import { ApiError } from '../api';
import * as db from './fixtures';
import * as feed from './feed-fixtures';
import type { Handler } from './index';
import { parse } from './index';

const hoursAgo = (h: number) =>
  new Date(Date.now() - h * 3_600_000).toISOString();

function findPaper(paperId: string) {
  const p = feed.feedPapers.find((x) => x.id === paperId);
  if (!p) throw new ApiError(404, 'Paper not found.');
  return p;
}

// The real API decides membership (task-4): a real workspace has no mock data
function requireMyWorkspace(workspaceId: string) {
  return (
    db.myWorkspaces.find((x) => x.id === workspaceId) ??
    db.realWorkspace(workspaceId)
  );
}

const sentences = (s: string) => s.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [s];
const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ------------------------------------------------------------ writing help

function polish(text: string) {
  return sentences(text.replace(/\s+/g, ' ').trim())
    .map((s) => capitalise(s.trim()).replace(/\bi\b/g, 'I'))
    .map((s) => (/[.!?]$/.test(s) ? s : `${s}.`))
    .join(' ');
}

function draftFromNotes(notes: string) {
  const items = notes
    .split(/\n|;|•|- /)
    .map((x) => x.trim())
    .filter(Boolean);
  const body = items.map((x) => polish(x)).join(' ');
  return `${body} Comments, pointers and questions are welcome.`;
}

const CATEGORY_RULES: [PostCategory, RegExp][] = [
  [
    'CALL_FOR_PAPERS',
    /\b(deadline|submission|submit|short papers|call for|cfp|proposals)\b/i,
  ],
  ['OPENING', /\b(hiring|position|msc|phd|postdoc|internship|assistant)\b/i],
  ['EVENT', /\b(workshop|seminar|talk|meetup|session|conference|webinar)\b/i],
  ['ACHIEVEMENT', /\b(accepted|award|funded|grant|published|won)\b/i],
  ['ANNOUNCEMENT', /\b(announce|applications|open until|launch)\b/i],
];

const TOPIC_RULES: [string, RegExp][] = [
  ['nlp', /\b(arabic|nlp|language|dialect|token|translation|speech|text)/i],
  ['machine-learning', /\b(model|learning|neural|transformer|llm|training)/i],
  ['computer-vision', /\b(image|vision|robot|diffusion|segmentation)/i],
  ['biology', /\b(protein|clinic|medical|ultrasound|fetal|biolog)/i],
  ['climate', /\b(climate|ocean|sea|water|aquifer|bekaa|drought)/i],
  ['materials', /\b(perovskite|solar|material|coating|battery)/i],
  ['public-health', /\b(health|vaccin|coverage|epidem|disease)/i],
];

// ------------------------------------------------------------ key terms

const KEY_TERMS: Record<string, KeyTermListResponse['terms']> = {
  [db.id(801)]: [
    {
      term: 'Self-attention',
      definition:
        'Each word looks at every other word in the sentence and decides how much each one matters for its own meaning.',
      sectionNumber: '3.2',
    },
    {
      term: 'Multi-head attention',
      definition:
        'Several attention calculations run side by side, so the model can track different kinds of relationships at once.',
      sectionNumber: '3.2.2',
    },
    {
      term: 'Positional encoding',
      definition:
        'A pattern added to each word’s vector so the model knows word order, since attention alone ignores it.',
      sectionNumber: '3.5',
    },
    {
      term: 'BLEU',
      definition:
        'A score for machine translation that counts how many word sequences match a human translation.',
      sectionNumber: '6.1',
    },
  ],
  [db.id(802)]: [
    {
      term: 'Pre-training',
      definition:
        'Teaching a model general language patterns on a large unlabelled corpus before adapting it to specific tasks.',
      sectionNumber: '3',
    },
    {
      term: 'Segmentation (Farasa)',
      definition:
        'Splitting Arabic words into prefixes, stems and suffixes before tokenising, which shrinks the vocabulary.',
      sectionNumber: '3.2',
    },
    {
      term: 'Fine-tuning',
      definition:
        'Training the pre-trained model a little more on labelled data for one task, such as sentiment.',
      sectionNumber: '4',
    },
  ],
};

// ------------------------------------------------------------ usage

const LIBRARY_QUESTIONS_PER_HOUR = 20;
let libraryQuestionsUsed = 2;

export const aiToolsRoutes: [string, string, Handler][] = [
  [
    'POST',
    '/ai/post-assist',
    ({ body }): PostAssistResponse => {
      const req = parse(postAssistRequestSchema, body);
      switch (req.action) {
        case 'DRAFT':
          return { body: draftFromNotes(req.body) };
        case 'POLISH':
          return { body: polish(req.body) };
        case 'SHORTEN':
          return {
            body: sentences(polish(req.body)).slice(0, 2).join(' ').trim(),
          };
        case 'FROM_PAPER': {
          const p = findPaper(req.paperId ?? '');
          const authors = p.authors.map((a) => a.name);
          const by =
            authors.length > 2
              ? `${authors[0]} and colleagues`
              : authors.join(' and ');
          return {
            body: `Worth reading: “${p.title}” by ${by}${p.venue ? ` (${p.venue}${p.year ? `, ${p.year}` : ''})` : ''}. ${p.takeaway} If you work on ${p.subtopics.join(' or ').toLowerCase()}, the method section is the part to start with.`,
          };
        }
      }
    },
  ],

  [
    'POST',
    '/ai/post-tags',
    ({ body }): PostTagSuggestionResponse => {
      const { body: text } = parse(postTagSuggestionRequestSchema, body);
      const category =
        CATEGORY_RULES.find(([, re]) => re.test(text))?.[0] ?? 'DISCUSSION';
      const topics = TOPIC_RULES.filter(([, re]) => re.test(text))
        .map(([slug]) => slug)
        .slice(0, 2);
      return { category, topics };
    },
  ],

  [
    'GET',
    '/workspaces/:wid/sessions/:sid/prep',
    ({ params }): SessionPrepResponse => {
      requireMyWorkspace(params.wid ?? '');
      const s = db.sessions.find(
        (x) => x.id === params.sid && x.workspace.id === params.wid,
      );
      if (!s) throw new ApiError(404, 'Session not found.');
      if (s.id === db.id(401)) {
        const paperTitle = 'Attention Is All You Need';
        return {
          sessionId: s.id,
          generatedAt: hoursAgo(3),
          overview:
            'Sections 3 and 4 explain how the Transformer is built (attention, multiple heads, position) and argue why attention beats recurrence on speed and long-range links.',
          questions: [
            {
              text: 'Why divide the dot products by √dₖ? What goes wrong in the softmax without it?',
              citation: { paperTitle, sectionNumber: '3.2.1' },
            },
            {
              text: 'What does each head gain from working in a smaller dimension, and why eight heads?',
              citation: { paperTitle, sectionNumber: '3.2.2' },
            },
            {
              text: 'Sinusoidal positions versus learned ones performed the same. Why might the authors still prefer sinusoids?',
              citation: { paperTitle, sectionNumber: '3.5' },
            },
            {
              text: 'Table 1 compares path lengths. Which row matters most for Arabic, with its long-distance agreement?',
              citation: { paperTitle, sectionNumber: '4' },
            },
          ],
          readingGuide: [
            {
              section: '3.1 Encoder and decoder stacks',
              minutes: 5,
              focus: 'Draw the block diagram from memory afterwards.',
            },
            {
              section: '3.2 Attention',
              minutes: 15,
              focus: 'Work through equation 1 with a three-word example.',
            },
            {
              section: '3.5 Positional encoding',
              minutes: 5,
              focus: 'Note why order needs to be added at all.',
            },
            {
              section: '4 Why self-attention',
              minutes: 10,
              focus: 'Read Table 1 row by row.',
            },
          ],
        };
      }
      const paperTitle = s.focusPaper?.title ?? null;
      return {
        sessionId: s.id,
        generatedAt: hoursAgo(5),
        overview: paperTitle
          ? `This session covers “${paperTitle}”. Read the introduction and method first; skim the related work.`
          : `“${s.title}” has no focus paper, so these questions are drawn from the club’s recent papers and discussion.`,
        questions: [
          {
            text: 'What is the single claim this work stands on, and what evidence carries it?',
            citation: paperTitle ? { paperTitle, sectionNumber: '1' } : null,
          },
          {
            text: 'Which result would you try to reproduce first, and what would you need?',
            citation: paperTitle ? { paperTitle, sectionNumber: '4' } : null,
          },
          {
            text: 'What would change if the data came from Lebanon or the region?',
            citation: null,
          },
        ],
        readingGuide: [
          {
            section: 'Introduction',
            minutes: 10,
            focus: 'Write down the question being answered.',
          },
          {
            section: 'Method',
            minutes: 20,
            focus: 'Mark one step you could not explain to a friend.',
          },
          {
            section: 'Results',
            minutes: 10,
            focus: 'Check whether the main table supports the claim.',
          },
        ],
      };
    },
  ],

  [
    'POST',
    '/me/achievements/extract',
    ({ body }): AchievementExtractResponse => {
      const { text } = parse(achievementExtractRequestSchema, body);
      const lines = text
        .split(/\n+/)
        .map((l) => l.trim())
        .filter((l) => l.length > 12);
      const candidates = lines
        .map((line) => {
          const year = Number(line.match(/\b(19[5-9]\d|20\d\d)\b/)?.[0]);
          const doi = line.match(/\b10\.\d{4,9}\/[^\s,;]+/)?.[0] ?? null;
          if (!year && !doi) return null;
          const quoted = line.match(/[“"]([^”"]+)[”"]/)?.[1];
          const type = /\b(grant|funded|funding)\b/i.test(line)
            ? 'GRANT'
            : /\b(award|prize|medal)\b/i.test(line)
              ? 'AWARD'
              : /\bpatent\b/i.test(line)
                ? 'PATENT'
                : /\bdataset\b/i.test(line)
                  ? 'DATASET'
                  : /\b(talk|keynote|presented|invited)\b/i.test(line)
                    ? 'CONFERENCE'
                    : 'PUBLICATION';
          const title =
            quoted ??
            line
              .replace(/\b10\.\d{4,9}\/[^\s,;]+/, '')
              .replace(/\(?\b(19|20)\d\d\b\)?/, '')
              .replace(/^[\s\-•\d.]+/, '')
              .replace(/[\s,.;]+$/, '')
              .trim();
          return {
            type,
            title: title || 'Untitled entry',
            year: year || new Date().getFullYear(),
            venue:
              line.match(
                /\b(NeurIPS|ACL|EMNLP|LREC|Nature|Science|ICML|CVPR|IEEE [A-Z][a-z]+)\b/,
              )?.[0] ?? null,
            proofUrl: doi ? `https://doi.org/${doi}` : null,
            confidence:
              doi || quoted ? 'HIGH' : title.length > 25 ? 'MEDIUM' : 'LOW',
          } as const;
        })
        .filter((c) => c !== null)
        .slice(0, 8);
      return { candidates };
    },
  ],

  [
    'GET',
    '/papers/:id/ai/terms',
    ({ params }): KeyTermListResponse => {
      const p = findPaper(params.id ?? '');
      return {
        terms: KEY_TERMS[p.id] ?? [
          ...p.subtopics.map((t, i) => ({
            term: t,
            definition: `The research area this paper belongs to; see how the authors frame ${t.toLowerCase()} in the introduction.`,
            sectionNumber: String(i + 1),
          })),
          {
            term: 'Baseline',
            definition:
              'The existing method the authors compare against, to show their result is an improvement.',
            sectionNumber: '4',
          },
        ],
      };
    },
  ],

  [
    'GET',
    '/me/collaborators',
    (): CollaboratorSuggestionListResponse => ({
      suggestions: (
        [
          [
            7,
            'Works on heat-stable perovskites; your climate reading list overlaps with her grant topic.',
            ['Materials science', 'Climate'],
          ],
          [
            5,
            'Studies vaccination coverage in North Lebanon and is looking for help with spatial models.',
            ['Public health', 'Machine learning'],
          ],
          [
            2,
            'Shares two clubs with you and recently posted Bekaa groundwater data he will share.',
            ['Water resources'],
          ],
        ] as const
      ).flatMap(([n, reason, sharedTopics]) => {
        const r = db.researchers.find((x) => x.id === db.id(n));
        return r
          ? [
              {
                researcher: { id: r.id, name: r.name, headline: r.headline },
                reason,
                sharedTopics: [...sharedTopics],
              },
            ]
          : [];
      }),
    }),
  ],

  [
    'GET',
    '/workspaces/:wid/ai/usage',
    ({ params }): AiUsageResponse => {
      requireMyWorkspace(params.wid ?? '');
      const now = new Date();
      const byFeature: AiUsageResponse['byFeature'] = [
        { feature: 'PAPER_QUESTION', count: 182 },
        { feature: 'LIBRARY_QUESTION', count: 64 + libraryQuestionsUsed },
        { feature: 'PAPER_SUMMARY', count: 41 },
        { feature: 'SESSION_PREP', count: 6 },
      ];
      return {
        periodStart: new Date(
          now.getFullYear(),
          now.getMonth(),
          1,
        ).toISOString(),
        periodEnd: new Date(
          now.getFullYear(),
          now.getMonth() + 1,
          1,
        ).toISOString(),
        used: byFeature.reduce((n, f) => n + f.count, 0),
        limit: 1000,
        byFeature,
      };
    },
  ],

  [
    'POST',
    '/workspaces/:wid/ask',
    ({ params, body }): LibraryAskResponse => {
      const w = requireMyWorkspace(params.wid ?? '');
      const { question } = parse(libraryAskRequestSchema, body);
      const resetsAt = new Date(Date.now() + 38 * 60_000).toISOString();
      if (libraryQuestionsUsed >= LIBRARY_QUESTIONS_PER_HOUR)
        throw new ApiError(429, 'You have used this hour’s library questions.');
      libraryQuestionsUsed += 1;
      const papers = db.papers.filter(
        (p) => p.workspace.id === w.id && p.index.status === 'INDEXED',
      );
      const cite = (title: RegExp, sectionNumber: string) => {
        const p = papers.find((x) => title.test(x.title));
        return p ? [{ paperId: p.id, paperTitle: p.title, sectionNumber }] : [];
      };
      const remaining = LIBRARY_QUESTIONS_PER_HOUR - libraryQuestionsUsed;
      let answer: LibraryAskResponse['answer'] = [];
      if (/attention|transformer|head|position|parallel/i.test(question)) {
        answer = [
          {
            text: 'Attention lets every token compare itself with every other token in one step, so long-range links do not decay with distance.',
            citations: cite(/Attention/, '3.2'),
          },
          {
            text: 'Splitting attention into several heads lets the model track different relationships, such as syntax and coreference, at the same time.',
            citations: cite(/Attention/, '3.2.2'),
          },
        ];
      } else if (/arabic|dialect|token|segment|levant/i.test(question)) {
        answer = [
          {
            text: 'Pre-segmenting Arabic words into prefixes, stems and suffixes shrinks the vocabulary and helps on dialect data.',
            citations: cite(/AraBERT/, '3.2'),
          },
          {
            text: 'Transformer encoders remain the baseline the club’s dialect work is compared against.',
            citations: cite(/Attention/, '6'),
          },
        ];
      }
      answer = answer.filter((a) => a.citations.length > 0);
      return answer.length
        ? { answer, grounded: true, remainingQuestions: remaining, resetsAt }
        : {
            answer: [
              {
                text: `None of the ${papers.length} indexed papers in ${w.name} covers this closely enough to answer. Try rephrasing, or add a paper on the topic.`,
                citations: [],
              },
            ],
            grounded: false,
            remainingQuestions: remaining,
            resetsAt,
          };
    },
  ],
];
