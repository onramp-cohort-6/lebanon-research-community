import {
  collectionCreateRequestSchema,
  paperSaveRequestSchema,
  postCommentCreateRequestSchema,
  postCreateRequestSchema,
  postReactionRequestSchema,
  type CollectionDetailResponse,
  type CollectionResponse,
  type PaperCardResponse,
  type PaperDetailResponse,
  type PaperFeedResponse,
  type PostCommentListResponse,
  type PostCommentResponse,
  type PostFeedResponse,
  type PostReactionResponse,
  type PostResponse,
} from '@repo/contracts';
import { ApiError } from '../api';
import * as db from './fixtures';
import * as feed from './feed-fixtures';
import type { Handler } from './index';
import { parse } from './index';

let nextId = 20_000;
const DAY = 86_400_000;

// ---------------------------------------------------------------- papers

function findPaper(paperId: string) {
  const paper = feed.feedPapers.find((p) => p.id === paperId);
  if (!paper) throw new ApiError(404, 'Paper not found.');
  return paper;
}

function collectionIdsFor(paperId: string) {
  return Object.entries(feed.collectionPapers)
    .filter(([, ids]) => ids.includes(paperId))
    .map(([cid]) => cid);
}

export function toCard(p: (typeof feed.feedPapers)[number]): PaperCardResponse {
  // Copy only card fields; the abstract is detail-only
  const card = { ...p } as Partial<typeof p>;
  delete card.abstract;
  return {
    ...(card as Omit<typeof p, 'abstract'>),
    postCount: feed.posts.filter(
      (x) =>
        x.visibility === 'PUBLIC' &&
        x.attachment?.type === 'PAPER' &&
        x.attachment.paperId === p.id,
    ).length,
    viewerCollectionIds: collectionIdsFor(p.id),
    workspaceCopies: feed.workspaceCopies[p.id] ?? [],
  };
}

// ---------------------------------------------------------------- posts

// The composer offers the viewer's real clubs (GET /workspaces/mine, task-6),
// which the mock data does not know: the real API decides membership, so a
// club the viewer posted to counts as theirs here
const postedSlugs = new Set<string>();
const memberSlugs = () =>
  new Set([...db.myWorkspaces.map((w) => w.slug), ...postedSlugs]);

/** The viewer sees public posts and posts from their own workspaces only. */
function canSee(p: feed.StoredPost) {
  return (
    p.visibility === 'PUBLIC' ||
    (!!p.workspace && memberSlugs().has(p.workspace.slug))
  );
}

function findPost(postId: string) {
  const post = feed.posts.find((p) => p.id === postId);
  // Same answer for "missing" and "not yours", so ids leak nothing
  if (!post || !canSee(post)) throw new ApiError(404, 'Post not found.');
  return post;
}

function commentTotal(postId: string) {
  return (feed.postComments[postId] ?? []).reduce(
    (n, c) => n + 1 + c.replies.length,
    0,
  );
}

function resolveAttachment(
  a: feed.StoredAttachment | null,
): PostResponse['attachment'] {
  if (!a) return null;
  if (a.type === 'PAPER')
    return { type: 'PAPER', paper: toCard(findPaper(a.paperId)) };
  if (a.type === 'SESSION') {
    const s = db.sessions.find((x) => x.id === a.sessionId);
    if (!s) return null;
    return {
      type: 'SESSION',
      session: {
        id: s.id,
        title: s.title,
        startsAt: s.startsAt,
        location: s.location,
        workspace: { slug: s.workspace.slug, name: s.workspace.name },
      },
    };
  }
  return a;
}

function toPost(p: feed.StoredPost): PostResponse {
  return {
    ...p,
    attachment: resolveAttachment(p.attachment),
    commentCount: commentTotal(p.id),
    viewerHasSaved: feed.savedPostIds.has(p.id),
  };
}

function institutionsOf(p: feed.StoredPost) {
  if (p.author.kind === 'ORGANIZATION') return [p.author.shortName];
  const r = db.researchers.find((x) => x.id === p.author.id);
  return r?.affiliations.map((a) => a.institution.shortName) ?? [];
}

const SINCE = { day: 1, week: 7, month: 30 } as const;

// ---------------------------------------------------------------- collections

function toCollection(
  c: (typeof feed.collections)[number],
): CollectionResponse {
  const ids = feed.collectionPapers[c.id] ?? [];
  return {
    ...c,
    paperCount: ids.length,
    preview: ids
      .slice(0, 3)
      .map((pid) => ({ id: pid, topic: findPaper(pid).topic })),
  };
}

function findCollection(collectionId: string) {
  const c = feed.collections.find((x) => x.id === collectionId);
  if (!c) throw new ApiError(404, 'Collection not found.');
  return c;
}

export const feedRoutes: [string, string, Handler][] = [
  ['GET', '/topics', () => ({ topics: feed.topics })],

  // ---- catalog
  [
    'GET',
    '/papers',
    ({ query }): PaperFeedResponse => {
      const q = query.get('q')?.toLowerCase().trim();
      const topic = query.get('topic');
      const sort = query.get('sort') ?? 'new';
      const list = feed.feedPapers
        .filter(
          (p) =>
            (!topic || p.topic === topic) &&
            (!q ||
              [
                p.title,
                p.takeaway,
                ...p.institutions,
                ...p.authors.map((a) => a.name),
                ...p.subtopics,
              ].some((s) => s.toLowerCase().includes(q))),
        )
        .map(toCard)
        .sort((a, b) => {
          if (sort === 'cited')
            return (b.citationCount ?? 0) - (a.citationCount ?? 0);
          if (sort === 'discussed') return b.postCount - a.postCount;
          return String(b.publishedAt).localeCompare(String(a.publishedAt));
        });
      return { papers: list, nextCursor: null };
    },
  ],

  [
    'GET',
    '/papers/:id',
    ({ params }): PaperDetailResponse => {
      const p = findPaper(params.id ?? '');
      const overview =
        p.id === db.id(801)
          ? db.attentionSummaries.SUMMARY
          : [
              {
                heading: 'In one sentence',
                points: [
                  {
                    text: p.takeaway,
                    citations: [{ sectionNumber: '1', paragraphId: 'g1' }],
                  },
                ],
              },
              {
                heading: 'What they did',
                points: [
                  {
                    text: p.abstract,
                    citations: [{ sectionNumber: '3', paragraphId: 'g3' }],
                  },
                ],
              },
            ];
      const similar = feed.feedPapers
        .filter(
          (x) =>
            x.id !== p.id &&
            (x.topic === p.topic ||
              x.subtopics.some((s) => p.subtopics.includes(s))),
        )
        .slice(0, 3)
        .map(toCard);
      return {
        ...toCard(p),
        abstract: p.abstract,
        doi: null,
        overview,
        similar,
      };
    },
  ],

  [
    'PUT',
    '/papers/:id/collections',
    ({ params, body }) => {
      const p = findPaper(params.id ?? '');
      const { collectionIds } = parse(paperSaveRequestSchema, body);
      collectionIds.forEach(findCollection);
      for (const c of feed.collections) {
        const ids = feed.collectionPapers[c.id] ?? [];
        const has = ids.includes(p.id);
        const want = collectionIds.includes(c.id);
        if (want && !has) {
          feed.collectionPapers[c.id] = [p.id, ...ids];
          c.updatedAt = new Date().toISOString();
        }
        if (!want && has)
          feed.collectionPapers[c.id] = ids.filter((x) => x !== p.id);
      }
      return { collectionIds: collectionIdsFor(p.id) };
    },
  ],

  // ---- posts
  [
    'GET',
    '/posts',
    ({ query }): PostFeedResponse => {
      const q = query.get('q')?.toLowerCase().trim();
      const category = query.get('category');
      const visibility = query.get('visibility');
      const workspace = query.get('workspace');
      const institution = query.get('institution');
      const authorId = query.get('authorId');
      const paperId = query.get('paperId');
      const since = query.get('since') as keyof typeof SINCE | null;
      const top = query.get('sort') === 'top';
      const list = feed.posts
        .filter(canSee)
        .filter(
          (p) =>
            (!category || p.category === category) &&
            (!visibility || p.visibility === visibility) &&
            (!workspace || p.workspace?.slug === workspace) &&
            (!institution || institutionsOf(p).includes(institution)) &&
            (!authorId || p.author.id === authorId) &&
            (!paperId ||
              (p.attachment?.type === 'PAPER' &&
                p.attachment.paperId === paperId)) &&
            (!since ||
              Date.now() - new Date(p.createdAt).getTime() <=
                SINCE[since] * DAY) &&
            (!q ||
              [p.body, p.author.name].some((s) => s.toLowerCase().includes(q))),
        )
        .sort((a, b) =>
          top
            ? b.reactions.like +
              b.reactions.congratulate -
              (a.reactions.like + a.reactions.congratulate)
            : String(b.createdAt).localeCompare(String(a.createdAt)),
        );
      return { posts: list.map(toPost), nextCursor: null };
    },
  ],

  [
    'GET',
    '/posts/:id',
    ({ params }): PostResponse => toPost(findPost(params.id ?? '')),
  ],

  [
    'POST',
    '/posts',
    ({ body }): PostResponse => {
      const input = parse(postCreateRequestSchema, body);
      let workspace: PostResponse['workspace'] = null;
      if (input.visibility === 'WORKSPACE') {
        const slug = input.workspaceSlug ?? '';
        const w = db.myWorkspaces.find((x) => x.slug === slug);
        if (!w) postedSlugs.add(slug);
        workspace = { slug, name: w?.name ?? slug };
      }
      let attachment: feed.StoredAttachment | null = null;
      const a = input.attachment;
      if (a?.type === 'PAPER') {
        findPaper(a.paperId); // catalog papers are public
        attachment = a;
      } else if (a?.type === 'SESSION') {
        const s = db.sessions.find((x) => x.id === a.sessionId);
        if (!s || !memberSlugs().has(s.workspace.slug))
          throw new ApiError(404, 'Session not found.');
        attachment = a;
      } else if (a?.type === 'ACHIEVEMENT') {
        const ach = db.myAchievements.find((x) => x.id === a.achievementId);
        if (!ach)
          throw new ApiError(403, 'You can only share your own achievements.');
        attachment = {
          type: 'ACHIEVEMENT',
          achievement: {
            id: ach.id,
            type: ach.type,
            title: ach.title,
            year: ach.year,
            status: ach.status,
            institution: ach.institution?.shortName ?? null,
          },
        };
      }
      const created: feed.StoredPost = {
        id: db.id(nextId++),
        author: {
          kind: 'USER',
          id: db.id(0),
          name: 'You',
          headline: 'CedarScholar member',
        },
        category: input.category,
        visibility: input.visibility,
        workspace,
        body: input.body,
        attachment,
        reactions: { like: 0, congratulate: 0 },
        viewerReaction: null,
        createdAt: new Date().toISOString(),
      };
      feed.posts.unshift(created);
      return toPost(created);
    },
  ],

  [
    'PUT',
    '/posts/:id/reaction',
    ({ params, body }): PostReactionResponse => {
      const p = findPost(params.id ?? '');
      const { type } = parse(postReactionRequestSchema, body);
      if (p.viewerReaction === 'LIKE') p.reactions.like -= 1;
      if (p.viewerReaction === 'CONGRATULATE') p.reactions.congratulate -= 1;
      p.viewerReaction = type;
      if (type === 'LIKE') p.reactions.like += 1;
      else p.reactions.congratulate += 1;
      return { reactions: p.reactions, viewerReaction: p.viewerReaction };
    },
  ],

  [
    'DELETE',
    '/posts/:id/reaction',
    ({ params }): PostReactionResponse => {
      const p = findPost(params.id ?? '');
      if (p.viewerReaction === 'LIKE') p.reactions.like -= 1;
      if (p.viewerReaction === 'CONGRATULATE') p.reactions.congratulate -= 1;
      p.viewerReaction = null;
      return { reactions: p.reactions, viewerReaction: null };
    },
  ],

  [
    'PUT',
    '/posts/:id/save',
    ({ params }) => {
      feed.savedPostIds.add(findPost(params.id ?? '').id);
      return { saved: true };
    },
  ],

  [
    'DELETE',
    '/posts/:id/save',
    ({ params }) => {
      feed.savedPostIds.delete(findPost(params.id ?? '').id);
      return { saved: false };
    },
  ],

  [
    'GET',
    '/posts/:id/comments',
    ({ params }): PostCommentListResponse => {
      const p = findPost(params.id ?? '');
      return {
        comments: feed.postComments[p.id] ?? [],
        total: commentTotal(p.id),
      };
    },
  ],

  [
    'POST',
    '/posts/:id/comments',
    ({ params, body }): PostCommentResponse => {
      const p = findPost(params.id ?? '');
      const input = parse(postCommentCreateRequestSchema, body);
      const reply = {
        id: db.id(nextId++),
        author: { id: db.id(0), name: 'You', headline: 'CedarScholar member' },
        body: input.body,
        createdAt: new Date().toISOString(),
      };
      const list = (feed.postComments[p.id] ??= []);
      if (input.parentId) {
        const parent = list.find((c) => c.id === input.parentId);
        if (!parent)
          throw new ApiError(404, 'The comment you replied to was deleted.');
        parent.replies.push(reply);
        return parent;
      }
      const created = { ...reply, replies: [] };
      list.push(created);
      return created;
    },
  ],

  [
    'GET',
    '/me/saved-posts',
    (): PostFeedResponse => ({
      posts: feed.posts
        .filter((p) => feed.savedPostIds.has(p.id) && canSee(p))
        .map(toPost),
      nextCursor: null,
    }),
  ],

  // ---- reading lists
  [
    'GET',
    '/me/collections',
    () => ({
      collections: [...feed.collections]
        .sort(
          (a, b) =>
            Number(b.isDefault) - Number(a.isDefault) ||
            String(b.updatedAt).localeCompare(String(a.updatedAt)),
        )
        .map(toCollection),
    }),
  ],

  [
    'POST',
    '/me/collections',
    ({ body }): CollectionResponse => {
      const input = parse(collectionCreateRequestSchema, body);
      if (
        feed.collections.some(
          (c) => c.name.toLowerCase() === input.name.toLowerCase(),
        )
      ) {
        throw new ApiError(409, 'You already have a list with that name.');
      }
      const created = {
        id: db.id(nextId++),
        name: input.name,
        description: input.description ?? null,
        isDefault: false,
        updatedAt: new Date().toISOString(),
      };
      feed.collections.push(created);
      feed.collectionPapers[created.id] = [];
      return toCollection(created);
    },
  ],

  [
    'GET',
    '/me/collections/:id',
    ({ params }): CollectionDetailResponse => {
      const c = findCollection(params.id ?? '');
      const papers = (feed.collectionPapers[c.id] ?? []).map((pid) =>
        toCard(findPaper(pid)),
      );
      return { ...toCollection(c), papers };
    },
  ],

  [
    'DELETE',
    '/me/collections/:id',
    ({ params }) => {
      const c = findCollection(params.id ?? '');
      if (c.isDefault)
        throw new ApiError(400, 'The Reading list cannot be deleted.');
      feed.collections.splice(feed.collections.indexOf(c), 1);
      delete feed.collectionPapers[c.id];
      return { deleted: true };
    },
  ],
];
