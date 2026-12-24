import { MATCH_END, MATCH_START, toSnippetParts } from './search-snippet';

const mark = (word: string) => `${MATCH_START}${word}${MATCH_END}`;

describe('toSnippetParts', () => {
  it('splits a headline into plain and matching pieces, in order', () => {
    expect(
      toSnippetParts(`Old ${mark('cedar')} ${mark('rings')} grow`),
    ).toEqual([
      { text: 'Old ', isMatch: false },
      { text: 'cedar', isMatch: true },
      { text: ' ', isMatch: false },
      { text: 'rings', isMatch: true },
      { text: ' grow', isMatch: false },
    ]);
  });

  it('has no empty pieces when a match starts or ends the text', () => {
    expect(toSnippetParts(mark('cedar'))).toEqual([
      { text: 'cedar', isMatch: true },
    ]);
    expect(toSnippetParts('')).toEqual([]);
  });

  it('keeps markup in a paper as plain text', () => {
    expect(toSnippetParts(`<b>x</b> ${mark('<i>')}`)).toEqual([
      { text: '<b>x</b> ', isMatch: false },
      { text: '<i>', isMatch: true },
    ]);
  });
});
