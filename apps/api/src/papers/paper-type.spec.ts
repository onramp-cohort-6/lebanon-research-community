import { paperTypeOf } from './paper-type';

describe('paperTypeOf', () => {
  it.each([
    ['10.1038/s41586', 'journal-article', 'PUBLISHED_PAPER'],
    ['10.18653/v1/n19', 'proceedings-article', 'PUBLISHED_PAPER'],
    ['10.1101/2020.01', 'posted-content', 'PREPRINT'],
    ['10.1000/r', 'report', 'REPORT'],
    ['10.1000/t', 'dissertation', 'THESIS'],
    ['10.1000/d', 'dataset', 'OTHER'],
    ['10.1000/j', 'journal', 'OTHER'],
    // Nothing known: no label
    ['10.1000/o', 'other', null],
    ['10.1000/n', undefined, null],
    // A repository's paper is never Published, whatever its record says
    ['10.2139/ssrn.1', 'journal-article', 'PREPRINT'],
    ['10.5281/zenodo.1', undefined, 'PREPRINT'],
    ['10.5281/zenodo.1', 'journal-article', 'PREPRINT'],
    ['10.5281/zenodo.2', 'dataset', 'OTHER'],
    ['10.5281/zenodo.3', 'dissertation', 'THESIS'],
  ])('%s recorded as %s is %s', (doi, recorded, type) => {
    expect(paperTypeOf(doi, recorded)).toBe(type);
  });
});
