/**
 * The files in papers/, written by `npm run demo:papers` and read by the seed
 * (task-29). `<arxivId>.json` is a paper's text; `<arxivId>.vectors.json`
 * holds the embeddings of its chunks and may be missing (see papers/README.md).
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type DemoChunk = {
  position: number;
  sectionHeading: string | null;
  firstParagraphId: string;
  lastParagraphId: string;
  text: string;
  tokenCount: number;
};

export type DemoPaper = {
  arxivId: string;
  version: number;
  sourceUrl: string;
  licence: { name: string; url: string };
  pdfSha256: string;
  title: string;
  authors: string[];
  year: number | null;
  venue: string | null;
  abstract: string;
  sections: {
    number: string;
    heading: string;
    isReferences: boolean;
    paragraphs: { id: string; text: string }[];
  }[];
  chunks: DemoChunk[];
};

export type DemoVectors = {
  model: string;
  dimensions: number;
  textsSha256: string; // of the chunks they were made from
  vectors: string[]; // encodeVector, one per chunk
};

export const PAPERS_DIR = join(__dirname, 'papers');

/** Vectors belong to these exact chunk texts, in this order. */
export const textsHash = (chunks: { text: string }[]) =>
  createHash('sha256')
    .update(JSON.stringify(chunks.map((c) => c.text)))
    .digest('hex');

const SCALE = 32767;

/**
 * A unit vector as base64 of 16-bit integers: a quarter of its size as JSON
 * numbers, and its cosine similarities stay the same to four decimals.
 */
export function encodeVector(vector: number[]): string {
  const bytes = Buffer.alloc(vector.length * 2);
  vector.forEach((v, i) => bytes.writeInt16LE(Math.round(v * SCALE), i * 2));
  return bytes.toString('base64');
}

export function decodeVector(encoded: string): number[] {
  const bytes = Buffer.from(encoded, 'base64');
  return Array.from(
    { length: bytes.length / 2 },
    (_, i) => bytes.readInt16LE(i * 2) / SCALE,
  );
}

/** Every demo paper, with its vectors, or null when they were not made yet. */
export function readDemoPapers(
  dir = PAPERS_DIR,
): { paper: DemoPaper; vectors: DemoVectors | null }[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json') && !f.endsWith('.vectors.json'))
    .sort()
    .map((file) => {
      const paper = JSON.parse(
        readFileSync(join(dir, file), 'utf8'),
      ) as DemoPaper;
      const path = join(dir, `${paper.arxivId}.vectors.json`);
      if (!existsSync(path)) return { paper, vectors: null };
      const vectors = JSON.parse(readFileSync(path, 'utf8')) as DemoVectors;
      if (
        vectors.textsSha256 !== textsHash(paper.chunks) ||
        vectors.vectors.length !== paper.chunks.length
      ) {
        throw new Error(
          `${path} was made from other text: run npm run demo:papers -- embed`,
        );
      }
      return { paper, vectors };
    });
}
