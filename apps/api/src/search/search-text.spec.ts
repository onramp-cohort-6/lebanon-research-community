import { asksForExactWords, engineCanAnswer } from './search-text';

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
  it.each(['"cedar tree"', 'cedar -pine', '-pine'])('yes: %s', (q) =>
    expect(asksForExactWords(q)).toBe(true),
  );
  it.each(['cedar tree', 'few-shot', 'state-of-the-art'])('no: %s', (q) =>
    expect(asksForExactWords(q)).toBe(false),
  );
});
