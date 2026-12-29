import {
  asksForExactWords,
  engineCanAnswer,
  withoutLooseDashes,
} from './search-text';

describe('engineCanAnswer', () => {
  it.each([
    'transformers',
    'thinking or repeating', // a sentence, not the operator
    'ORACLE databases',
    'few-shot learning',
    '"attention is all"',
    'cedar -pine',
    'the cedar',
    'أرز لبنان',
    'ORACLE databases',
  ])('yes: %s', (q) => expect(engineCanAnswer(q)).toBe(true));

  it.each([
    '',
    'the',
    '-cedar',
    '-"cedar tree"',
    'cedar OR pine',
    '& | !',
    '"',
  ])('no: %s', (q) => expect(engineCanAnswer(q)).toBe(false));
});

describe('asksForExactWords', () => {
  it.each(['"cedar tree"', 'cedar -pine', '-pine', 'cedar -"pine tree"'])(
    'yes: %s',
    (q) => expect(asksForExactWords(q)).toBe(true),
  );
  it.each([
    'cedar tree',
    'few-shot',
    'state-of-the-art',
    'BERT - a language model',
    'how do cedars survive at -5 degrees',
    'a 5" pipe',
  ])('no: %s', (q) => expect(asksForExactWords(q)).toBe(false));
});

it.each([
  ['Cedar - growth in Lebanon', 'Cedar  growth in Lebanon'],
  ['cedar -- growth -', 'cedar  growth '],
  ['cedar -pine few-shot', 'cedar -pine few-shot'],
])('removes only a dash between words: %s', (q, expected) =>
  expect(withoutLooseDashes(q)).toBe(expected),
);
