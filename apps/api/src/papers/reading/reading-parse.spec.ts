import type { Citation } from '@repo/contracts';
import type { ReaderSection } from '../indexing/paper-text';
import {
  LineSplitter,
  paragraphIndex,
  parseLine,
  toBlocks,
  toPoint,
  pointText,
} from './reading-parse';

const sections: ReaderSection[] = [
  {
    number: '1',
    heading: 'Introduction',
    isReferences: false,
    paragraphs: [
      { id: 's1p1', text: 'a' },
      { id: 's1p2', text: 'b' },
    ],
  },
  {
    number: '',
    heading: 'Conclusion',
    isReferences: false,
    paragraphs: [{ id: 's2p1', text: 'c' }],
  },
];
const paragraphs = paragraphIndex(sections);

describe('LineSplitter', () => {
  it('joins a line split across chunks', () => {
    const splitter = new LineSplitter();
    expect(splitter.push('{"heading":"Pro')).toEqual([]);
    expect(splitter.push('blem"}\n{"heading"')).toEqual([
      '{"heading":"Problem"}',
    ]);
    expect(splitter.push(':"Method"}\n\n')).toEqual([
      '{"heading":"Method"}',
      '',
    ]);
  });

  it('flushes the last line that has no newline', () => {
    const splitter = new LineSplitter();
    splitter.push('last');
    expect(splitter.flush()).toEqual(['last']);
    expect(splitter.flush()).toEqual(['']);
  });
});

describe('parseLine', () => {
  it('reads an object with a heading and text', () => {
    expect(
      parseLine('{"heading":"Method","text":"It works.","cite":["s1p1"]}'),
    ).toEqual({ heading: 'Method', text: 'It works.', cite: ['s1p1'] });
  });

  it.each([
    '',
    '   ',
    '```json',
    '```',
    'not json at all',
    '[1,2]',
    '"text"',
    '{"heading":"Method"}',
    '{"text":"x"}',
    '{"heading":1,"text":"x"}',
  ])('ignores %j', (line) => {
    expect(parseLine(line)).toBeNull();
  });
});

describe('toPoint', () => {
  const raw = (over: Partial<Parameters<typeof toPoint>[0]> = {}) => ({
    heading: 'Method',
    text: ' It works. ',
    cite: ['s1p1'],
    ...over,
  });

  it('maps cited ids to their section', () => {
    expect(
      toPoint(raw({ cite: ['s1p2', 's2p1'] }), paragraphs, 'SUMMARY'),
    ).toEqual({
      heading: 'Method',
      point: {
        text: 'It works.',
        citations: [
          { sectionNumber: '1', paragraphId: 's1p2' },
          // A named heading has no number: its title stands in
          { sectionNumber: 'Conclusion', paragraphId: 's2p1' },
        ],
      },
    });
  });

  it('drops ids that are not in the paper, and repeats', () => {
    const result = toPoint(
      raw({ cite: ['s9p9', 's1p1', 's1p1', 7, null] }),
      paragraphs,
      'SUMMARY',
    );
    expect(result?.point.citations).toEqual([
      { sectionNumber: '1', paragraphId: 's1p1' },
    ]);
  });

  it('drops a SUMMARY point with no valid citation', () => {
    expect(toPoint(raw({ cite: ['s9p9'] }), paragraphs, 'SUMMARY')).toBeNull();
    expect(toPoint(raw({ cite: undefined }), paragraphs, 'SUMMARY')).toBeNull();
  });

  it('drops a point the shared schema refuses', () => {
    // A paragraph index entry gone wrong: no section number
    const broken = new Map([
      ['s1p1', { paragraphId: 's1p1' } as unknown as Citation],
    ]);
    expect(toPoint(raw(), broken, 'SUMMARY')).toBeNull();
  });

  it('keeps an uncited point in the other modes', () => {
    const result = toPoint(
      raw({ heading: 'Setup', cite: ['s9p9'] }),
      paragraphs,
      'TECHNICAL',
    );
    expect(result?.point.citations).toEqual([]);
  });

  it('drops an unknown heading and matches the others case-blind', () => {
    expect(
      toPoint(raw({ heading: 'Summary' }), paragraphs, 'SUMMARY'),
    ).toBeNull();
    expect(
      toPoint(raw({ heading: 'method' }), paragraphs, 'SUMMARY')?.heading,
    ).toBe('Method');
    // Method is a SUMMARY heading, not a GAPS one
    expect(toPoint(raw(), paragraphs, 'GAPS')).toBeNull();
  });

  it('drops an empty text and cuts a long one to 1,000 characters', () => {
    expect(toPoint(raw({ text: '  ' }), paragraphs, 'SUMMARY')).toBeNull();
    expect(
      toPoint(raw({ text: 'y'.repeat(2_000) }), paragraphs, 'SUMMARY')?.point
        .text,
    ).toHaveLength(1_000);
  });
});

describe('toBlocks', () => {
  it('groups points in the mode heading order and skips empty headings', () => {
    const point = (text: string) => ({ text, citations: [] });
    expect(
      toBlocks('SUMMARY', [
        { heading: 'Key results', point: point('r1') },
        { heading: 'Problem', point: point('p1') },
        { heading: 'Key results', point: point('r2') },
      ]),
    ).toEqual([
      { heading: 'Problem', points: [point('p1')] },
      { heading: 'Key results', points: [point('r1'), point('r2')] },
    ]);
  });
});

describe('pointText (task-97)', () => {
  it('removes the paragraph codes a real answer had in its text', () => {
    expect(
      pointText(
        'They struggle with tasks like math word problems [s2p2, s4p0]. Standard prompting often fails for complex reasoning [s2p2, s5p2].',
      ),
    ).toBe(
      'They struggle with tasks like math word problems. Standard prompting often fails for complex reasoning.',
    );
  });

  it.each([
    ['A claim (s3p1–s3p4), then more.', 'A claim, then more.'],
    ['A claim [s1p0; s3p0 and s4p1].', 'A claim.'],
    ['A claim [s1p0, s2p1, and s3p2].', 'A claim.'],
    ['A claim [s1p0—s1p4] holds.', 'A claim holds.'],
    ['The [s1p0]claim is supported.', 'The claim is supported.'],
    ['They call it "a claim [s1p0]" twice.', 'They call it "a claim" twice.'],
    ['[s1p0] [s2p0].', ''],
    ['Receptor 1 (S1P1) and others (S1P1, S1P3).', null],
    ['It cites [12] and uses f(x) on S2P [see 3].', null],
  ])('%s', (text, expected) => {
    expect(pointText(text)).toBe(expected ?? text);
  });

  it('stays fast on a long run of spaces', () => {
    // Took over 10 s when the pattern began with the space before a code
    expect(pointText(`x${' '.repeat(100_000)}[s1p0]y`)).toBe('x y');
    expect(pointText(`x${' '.repeat(100_000)}y`)).toHaveLength(1);
  });
});
