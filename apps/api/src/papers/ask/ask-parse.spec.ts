import type { ReaderSection } from '../indexing/paper-text';
import { paragraphIndex } from '../reading/reading-parse';
import { paragraphOrder, toAskPoint, type Passage } from './ask-parse';

const sections: ReaderSection[] = [
  {
    number: '1',
    heading: 'Intro',
    isReferences: false,
    paragraphs: [
      { id: 's1p1', text: 'a' },
      { id: 's1p2', text: 'b' },
    ],
  },
  {
    number: '',
    heading: 'Abstract',
    isReferences: false,
    paragraphs: [
      { id: 's2p1', text: 'c' },
      { id: 's2p2', text: 'd' },
      { id: 's2p3', text: 'e' },
    ],
  },
];
const paragraphs = paragraphIndex(sections);
const order = paragraphOrder(sections);

const passage = (id: string, first: string, last: string): Passage => ({
  id,
  text: 't',
  sectionHeading: null,
  firstParagraphId: first,
  lastParagraphId: last,
  similarity: 0.8,
});
const passages = [passage('c1', 's1p2', 's2p1'), passage('c2', 's2p3', 's2p3')];
const parse = (value: unknown) =>
  toAskPoint(JSON.stringify(value), passages, paragraphs, order);

describe('toAskPoint', () => {
  it('keeps a citation inside a passage, including one between its first and last id', () => {
    expect(parse({ text: 'ok', cite: ['s1p2', 's2p1'] })).toEqual({
      point: {
        text: 'ok',
        citations: [
          { sectionNumber: '1', paragraphId: 's1p2' },
          { sectionNumber: 'Abstract', paragraphId: 's2p1' },
        ],
      },
      chunkIds: ['c1', 'c1'],
    });
  });

  it('drops a citation outside every retrieved passage, and one that does not exist', () => {
    const point = parse({
      text: 'ok',
      cite: ['s1p1', 's2p2', 's99p99', 's2p3'],
    });
    expect(point!.point.citations.map((c) => c.paragraphId)).toEqual(['s2p3']);
    expect(point!.chunkIds).toEqual(['c2']);
  });

  it('keeps a point with no valid citation (the answer is then not grounded)', () => {
    expect(
      parse({ text: 'The paper does not answer this.', cite: [] }),
    ).toEqual({
      point: { text: 'The paper does not answer this.', citations: [] },
      chunkIds: [],
    });
  });

  it('lists a paragraph once, and ignores ids that are not strings', () => {
    const point = parse({ text: 'ok', cite: ['s2p3', 's2p3', 7, null] });
    expect(point!.point.citations).toHaveLength(1);
  });

  it('is null for junk, a blank text, or text that is not a string', () => {
    expect(
      toAskPoint('this is not json', passages, paragraphs, order),
    ).toBeNull();
    expect(toAskPoint('```json', passages, paragraphs, order)).toBeNull();
    expect(parse({ text: '  ', cite: [] })).toBeNull();
    expect(parse({ text: 5, cite: [] })).toBeNull();
  });
});
