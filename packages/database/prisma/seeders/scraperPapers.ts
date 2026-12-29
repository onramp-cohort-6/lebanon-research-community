/**
 * Real public papers from the team's scraper project, so search has something
 * to find (task-111): ACL Anthology (CC BY 4.0), arXiv metadata and ORKG (CC0).
 * Not part of the seed, and the file stays out of git.
 *
 *   npm run db:papers -- add <file.jsonl>   add what is not in the catalog yet
 *   npm run db:papers -- remove             delete them, except any in a club or a reading list
 *
 * Each line is one paper as the scraper stores it: `site` (acl, arxiv, orkg)
 * with its `title`, `authors`, `abstract`, `doi`, `arxivId`, `year`,
 * `publishedAt`, `venue` and `primaryCategory`. How to export it:
 * docs/search-plan.md. A paper with neither a DOI nor an arXiv id is skipped
 * (CHECK paper_identifier_check).
 *
 * Their ids start with ID_PREFIX, the only thing `remove` matches.
 */
import 'dotenv/config';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { prisma } from '../../src/client';

const ID_PREFIX = '5c4a9e7d';
const BATCH = 500;

interface ScrapedPaper {
  site: 'acl' | 'arxiv' | 'orkg';
  title: string;
  authors?: string[];
  abstract?: string;
  doi?: string;
  arxivId?: string;
  year?: number;
  publishedAt?: string;
  venue?: string;
  primaryCategory?: string;
}

// The source with the most details first: the same paper is kept once
const SITES = ['acl', 'arxiv', 'orkg'];

// Only categories that are one of our subtopics; the others get none
const SUBTOPIC: Record<string, string> = {
  'cs.CL': 'natural-language-processing',
  'cs.LG': 'machine-learning-methods',
  'stat.ML': 'machine-learning-methods',
  'cs.CV': 'image-recognition',
  'cs.IR': 'information-retrieval',
  'cs.RO': 'robotics',
};

const clean = (text: string) => text.replace(/\s+/g, ' ').trim();
const titleKey = (title: string) =>
  title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** The same paper always gets the same id, with our prefix (UUID version 8). */
function idOf(identifier: string): string {
  const hex = createHash('sha256').update(identifier).digest('hex');
  return `${ID_PREFIX}-${hex.slice(0, 4)}-8${hex.slice(4, 7)}-8${hex.slice(7, 10)}-${hex.slice(10, 22)}`;
}

function toRows(lines: ScrapedPaper[]) {
  const seen = new Set<string>();
  const isNew = (keys: string[]) => {
    if (keys.some((key) => seen.has(key))) return false;
    keys.forEach((key) => seen.add(key));
    return true;
  };
  return lines
    .toSorted((a, b) => SITES.indexOf(a.site) - SITES.indexOf(b.site))
    .flatMap((line) => {
      const doi = line.doi?.trim().toLowerCase() || null;
      const arxivId = line.arxivId?.trim().replace(/v\d+$/, '') || null;
      const title = clean(line.title ?? '');
      const identifier = arxivId ?? doi;
      if (!identifier || !title || title.length > 500) return [];
      const keys = [titleKey(title), doi, arxivId].filter(
        (key) => key !== null,
      );
      if (!isNew(keys)) return [];
      const subtopic =
        line.site === 'acl'
          ? 'natural-language-processing'
          : SUBTOPIC[line.primaryCategory ?? ''];
      return [
        {
          paper: {
            id: idOf(identifier),
            title,
            abstract: clean(line.abstract ?? ''),
            venue:
              line.site === 'arxiv' ? 'arXiv' : clean(line.venue ?? '') || null,
            year: line.year ?? (Number(line.publishedAt?.slice(0, 4)) || null),
            doi,
            arxivId,
            lookupStatus: 'FOUND',
          },
          authors: (line.authors ?? []).map(clean).filter(Boolean),
          subtopic,
        },
      ];
    });
}

async function add(file: string) {
  const lines = readFileSync(file, 'utf8').split('\n').filter(Boolean);
  const rows = toRows(lines.map((line) => JSON.parse(line) as ScrapedPaper));
  const subtopics = new Map(
    (await prisma.subtopic.findMany({ select: { id: true, slug: true } })).map(
      (s) => [s.slug, s.id],
    ),
  );
  let added = 0;
  for (let start = 0; start < rows.length; start += BATCH) {
    const batch = rows.slice(start, start + BATCH);
    added += await prisma.$transaction(async (tx) => {
      // One already in the catalog under its own id keeps its row
      const inserted = await tx.paper.createManyAndReturn({
        data: batch.map((row) => row.paper),
        skipDuplicates: true,
        select: { id: true },
      });
      const ids = new Set(inserted.map((row) => row.id));
      const mine = batch.filter((row) => ids.has(row.paper.id));
      await tx.paperAuthor.createMany({
        data: mine.flatMap(({ paper, authors }) =>
          authors.map((name, position) => ({
            paperId: paper.id,
            position,
            name: name.slice(0, 300),
          })),
        ),
      });
      await tx.paperSubtopic.createMany({
        data: mine.flatMap(({ paper, subtopic }) => {
          const subtopicId = subtopic && subtopics.get(subtopic);
          return subtopicId ? [{ paperId: paper.id, subtopicId }] : [];
        }),
      });
      return ids.size;
    });
  }
  console.log(
    `${lines.length} lines, ${rows.length} distinct papers with an identifier, ${added} added`,
  );
}

async function remove() {
  const ours = {
    gte: `${ID_PREFIX}-0000-0000-0000-000000000000`,
    lte: `${ID_PREFIX}-ffff-ffff-ffff-ffffffffffff`,
  };
  const { count } = await prisma.paper.deleteMany({
    where: {
      id: ours,
      workspacePapers: { none: {} },
      collectionPapers: { none: {} },
    },
  });
  const kept = await prisma.paper.count({ where: { id: ours } });
  console.log(`${count} papers removed, ${kept} kept (in a club or a list)`);
}

async function main() {
  const [command, file] = process.argv.slice(2);
  if (command === 'add' && file) {
    // npm runs this in packages/database: a relative path is from where you are
    await add(resolve(process.env.INIT_CWD ?? '.', file));
  } else if (command === 'remove') {
    await remove();
  } else {
    throw new Error('Usage: npm run db:papers -- add <file.jsonl> | remove');
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
