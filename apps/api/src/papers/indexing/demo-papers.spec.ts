import {
  decodeVector,
  encodeVector,
  readDemoPapers,
} from '../../../../../packages/database/prisma/seeders/demoPaperFiles';
import {
  LIBRARY,
  SEED_RANKING_WEIGHT,
} from '../../../../../packages/database/prisma/seeders/demoData';
import { EMBEDDING_DIMENSIONS, EMBEDDING_MODEL } from '../../ai/ai.constants';
import { fakeVector } from '../../ai/fake.provider';
import { RANKING_WEIGHT } from '../../workspaces/rating-rules';
import { chunkSections } from './paper-text';

// The seed cannot import the app, so its files are checked against it here
describe('demo papers (packages/database/prisma/seeders/papers)', () => {
  const demo = readDemoPapers(); // throws when vectors are of other text

  it('covers every paper the seed puts in a library', () => {
    expect(new Set(demo.map((d) => d.paper.arxivId))).toEqual(
      new Set(LIBRARY.map((l) => l.arxivId)),
    );
  });

  it.each(demo)('$paper.arxivId: open licence, current chunks', (entry) => {
    const { paper, vectors } = entry;
    expect(['CC BY 4.0', 'CC0 1.0']).toContain(paper.licence.name);
    expect(paper.sourceUrl).toBe(
      `https://arxiv.org/abs/${paper.arxivId}v${paper.version}`,
    );
    expect(paper.authors.length).toBeGreaterThan(0);
    // Fails when the chunking changes: run demo:papers extract, then embed
    expect(chunkSections(paper.sections)).toEqual(paper.chunks);
    if (vectors) {
      expect(vectors.model).toBe(EMBEDDING_MODEL);
      for (const vector of vectors.vectors.map(decodeVector)) {
        expect(vector).toHaveLength(EMBEDDING_DIMENSIONS);
        expect(Math.hypot(...vector)).toBeCloseTo(1, 3);
      }
    }
  });

  it('stores a vector compactly without changing its similarities', () => {
    const vector = fakeVector('cedar trees grow slowly');
    const stored = decodeVector(encodeVector(vector));
    const cosine =
      stored.reduce((sum, v, i) => sum + v * vector[i]!, 0) /
      Math.hypot(...stored);
    expect(cosine).toBeCloseTo(1, 5);
  });

  it('ranks seeded clubs with the weight the app uses', () => {
    expect(SEED_RANKING_WEIGHT).toBe(RANKING_WEIGHT);
  });
});
