import { PrismaClient } from '../../src/generated/prisma/client';
import {
  LIBRARY,
  PAPER_CITATIONS,
  PAPER_SUBTOPICS,
  PAPER_TAKEAWAYS,
} from './demoData';
import { subtopicIdsOf } from './seedTopics';
import {
  decodeVector,
  readDemoPapers,
  type DemoPaper,
  type DemoVectors,
} from './demoPaperFiles';

/**
 * Puts the demo papers in their clubs' libraries, already indexed: reader
 * text, chunks and vectors come from papers/, so nothing is downloaded and no
 * AI call is made. Safe to re-run: a copy already in the library is kept, and
 * only chunks still without a vector get theirs.
 */
export async function seedPapers(prisma: PrismaClient) {
  const papers = new Map(readDemoPapers().map((p) => [p.paper.arxivId, p]));
  const missing = new Set<string>();
  for (const { club, arxivId, addedBy } of LIBRARY) {
    const found = papers.get(arxivId);
    if (!found) throw new Error(`papers/${arxivId}.json is missing`);
    const { paper, vectors } = found;
    const { id: workspaceId } = await prisma.workspace.findUniqueOrThrow({
      where: { slug: club },
      select: { id: true },
    });
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: addedBy },
      select: { id: true },
    });
    const paperId = await catalogEntry(prisma, paper);
    const existing = await prisma.workspacePaper.findUnique({
      where: { workspaceId_paperId: { workspaceId, paperId } },
      select: { id: true },
    });
    const copyId =
      existing?.id ??
      (await addCopy(prisma, workspaceId, paperId, user.id, paper));
    if (vectors) await fillVectors(prisma, workspaceId, copyId, paper, vectors);
    else missing.add(arxivId);
  }
  console.log(`Seeded ${LIBRARY.length} indexed papers`);
  if (missing.size > 0) {
    console.warn(
      `No vectors yet for ${[...missing].join(', ')}: these papers open and summarise, but search and Ask find nothing in them. Someone with a GEMINI_API_KEY runs "npm run demo:papers -- embed" once and commits the files; then run the seed again.`,
    );
  }
}

/**
 * The public catalog's row, shared by every club; an existing one is kept, and
 * only gets the takeaway, citation count and tags it lacks.
 */
async function catalogEntry(prisma: PrismaClient, paper: DemoPaper) {
  const { id } = await prisma.paper.upsert({
    where: { arxivId: paper.arxivId },
    create: {
      arxivId: paper.arxivId,
      title: paper.title,
      abstract: paper.abstract,
      venue: paper.venue,
      year: paper.year,
      lookupStatus: 'FOUND',
      authors: {
        create: paper.authors.map((name, position) => ({ name, position })),
      },
    },
    update: {},
    select: { id: true },
  });
  await prisma.paper.updateMany({
    where: { id, takeaway: null },
    data: { takeaway: PAPER_TAKEAWAYS[paper.arxivId] ?? null },
  });
  await prisma.paper.updateMany({
    where: { id, citationCount: null },
    data: { citationCount: PAPER_CITATIONS[paper.arxivId] ?? null },
  });
  const tags = await subtopicIdsOf(
    prisma,
    PAPER_SUBTOPICS[paper.arxivId] ?? [],
  );
  await prisma.paperSubtopic.createMany({
    data: tags.map((subtopicId) => ({ paperId: id, subtopicId })),
    skipDuplicates: true,
  });
  return id;
}

/**
 * The credit CC BY asks for, as the reader's last section. Marked like the
 * references, so it never reaches search or an AI prompt.
 */
export const creditSection = (paper: DemoPaper) => ({
  number: '',
  heading: 'Source and licence',
  isReferences: true,
  paragraphs: [
    `${paper.title}, by ${paper.authors.join(', ')}. ${paper.sourceUrl}`,
    `Shared under ${paper.licence.name}: ${paper.licence.url}`,
    'Changes made: the text was extracted from the PDF; figures and page layout are left out. The authors do not endorse CedarScholar.',
  ].map((text, i) => ({ id: `s${paper.sections.length}p${i}`, text })),
});

/** One club's copy with its chunks, whole or not at all. */
async function addCopy(
  prisma: PrismaClient,
  workspaceId: string,
  paperId: string,
  addedById: string,
  paper: DemoPaper,
) {
  return prisma.$transaction(async (tx) => {
    const { id } = await tx.workspacePaper.create({
      data: {
        workspaceId,
        paperId,
        addedById,
        indexStatus: 'INDEXED',
        indexSource: 'ARXIV_PDF',
        indexedChunks: paper.chunks.length,
        totalChunks: paper.chunks.length,
        readerText: [...paper.sections, creditSection(paper)],
      },
      select: { id: true },
    });
    await tx.paperChunk.createMany({
      data: paper.chunks.map((chunk) => ({
        ...chunk,
        workspaceId,
        workspacePaperId: id,
        embeddingModel: '', // set with the vector: '' matches no search
      })),
    });
    return id;
  });
}

/** Only where the text is the one embedded and no vector is there yet. */
async function fillVectors(
  prisma: PrismaClient,
  workspaceId: string,
  workspacePaperId: string,
  paper: DemoPaper,
  file: DemoVectors,
) {
  await prisma.$transaction(async (tx) => {
    for (const [i, chunk] of paper.chunks.entries()) {
      const vector = `[${decodeVector(file.vectors[i]).join(',')}]`;
      await tx.$executeRaw`
        UPDATE "public"."paper_chunk"
        SET embedding = ${vector}::vector, embedding_model = ${file.model}
        WHERE workspace_id = ${workspaceId}::uuid
          AND workspace_paper_id = ${workspacePaperId}::uuid
          AND position = ${chunk.position} AND text = ${chunk.text}
          AND embedding IS NULL`;
    }
  });
}
