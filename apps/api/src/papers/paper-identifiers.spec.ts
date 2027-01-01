import {
  normalizeArxivId,
  normalizeDoi,
  parsePaperIdentifier,
} from './paper-identifiers';

// One DOI or arXiv id is one Paper row (docs/schema-review.md section 10)
describe('paper identifiers', () => {
  it.each([
    ['10.1145/3292500.3330701', '10.1145/3292500.3330701'],
    ['10.1038/NATURE14539', '10.1038/nature14539'],
    ['https://doi.org/10.1038/Nature14539', '10.1038/nature14539'],
    ['http://dx.doi.org/10.1000/ABC', '10.1000/abc'],
    ['doi: 10.1000/xyz ', '10.1000/xyz'],
  ])('stores the DOI %s as %s', (input, stored) => {
    expect(normalizeDoi(input)).toBe(stored);
  });

  it.each(['1234.5678', '10.12/x', 'not a doi', '10.1000/'])(
    'refuses %s as a DOI',
    (input) => {
      expect(normalizeDoi(input)).toBeNull();
    },
  );

  it.each([
    ['2401.01234', '2401.01234'],
    ['2401.01234v3', '2401.01234'],
    ['arXiv:1706.03762v7', '1706.03762'],
    ['https://arxiv.org/abs/1706.03762v2', '1706.03762'],
    ['https://arxiv.org/pdf/1706.03762.pdf', '1706.03762'],
    ['hep-th/9901001v1', 'hep-th/9901001'],
    ['math.GT/0309136', 'math.GT/0309136'],
  ])('stores the arXiv id %s as %s', (input, stored) => {
    expect(normalizeArxivId(input)).toBe(stored);
  });

  it.each(['10.1000/abc', '2401', 'v2', 'arxiv:'])(
    'refuses %s as an arXiv id',
    (input) => {
      expect(normalizeArxivId(input)).toBeNull();
    },
  );

  it.each([
    ['10.1038/NATURE14539', { kind: 'DOI', value: '10.1038/nature14539' }],
    ['doi.org/10.1000/abc', { kind: 'DOI', value: '10.1000/abc' }],
    ['www.doi.org/10.1000/abc', { kind: 'DOI', value: '10.1000/abc' }],
    ['2401.01234v2', { kind: 'ARXIV', value: '2401.01234' }],
    ['arxiv.org/abs/2401.01234', { kind: 'ARXIV', value: '2401.01234' }],
    // arXiv's own DOI is the same paper as its id
    ['10.48550/arXiv.2401.01234', { kind: 'ARXIV', value: '2401.01234' }],
    [
      'https://doi.org/10.48550/arXiv.2401.01234',
      { kind: 'ARXIV', value: '2401.01234' },
    ],
    [
      '10.48550/arXiv.math.GT/0309136',
      { kind: 'ARXIV', value: 'math.GT/0309136' },
    ],
    ['math.gt/0309136', { kind: 'ARXIV', value: 'math.GT/0309136' }],
    ['HEP-TH/9901001', { kind: 'ARXIV', value: 'hep-th/9901001' }],
    ['my best paper', null],
    ['https://example.com/2401.01234', null],
  ])('tells what %s is', (input, parsed) => {
    expect(parsePaperIdentifier(input)).toEqual(parsed);
  });
});
