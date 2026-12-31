import { matchAuthor } from './author-match';

const paper = (...names: string[]) =>
  names.map((name, position) => ({ position, name }));

describe('matchAuthor', () => {
  // Same person, written another way: accents, case, hyphens, order
  it.each([
    ['Rana Haddad', 'Rana Haddad'],
    ['rana haddad', 'RANA HADDAD'],
    ['Rana Haddad', 'Haddad, Rana'],
    ['Joelle Khoury', 'Joëlle Khoury'],
    ['Jean Pierre El Zoghbi', 'Jean-Pierre El-Zoghbi'],
    ['Mohamad A. Krayem', 'Mohamad A Krayem'],
    ['رنا حداد', 'رنا حداد'],
    ['رَنا حدّاد', 'رنا حداد'], // with and without vowel marks
    ['राम कुमार', 'राम कुमार'],
  ])('accepts %s as the author %s', (person, author) => {
    expect(matchAuthor(person, paper('Karim Saad', author))).toEqual({
      kind: 'SAME',
      position: 1,
    });
  });

  // Never accepted without a person; the closest author is suggested
  it.each([
    ['an initial', 'Rana Haddad', 'R. Haddad'],
    ['a middle name', 'Hampig Kourie', 'Hampig Raphael Kourie'],
    ['a missing middle name', 'Hampig Raphael Kourie', 'Hampig Kourie'],
    ['another spelling', 'Mohamad Mroueh', 'Mohammad Mroueh'],
    ['a particle spelled another way', 'Rita El Zoghbi', 'Rita El Zoghby'],
    ['a similar word beside the same one', 'Hana Hani', 'Hani Rana'],
    ['initials outside the basic plane', '𐐀. 𐐁.', '𐐀. 𐐁.'],
    ['only initials and a family name on both', 'R. Haddad', 'R. Haddad'],
  ])('sends %s to a person', (_, person, author) => {
    expect(matchAuthor(person, paper('Karim Saad', author))).toEqual({
      kind: 'UNCLEAR',
      position: 1,
    });
  });

  it.each([
    ['another person', 'Layla Nasser'],
    ['only the family name in common', 'Layla Haddad'],
    ['only the first name in common', 'Rana Nasser'],
    ['another initial', 'M. Haddad'],
    ['one word', 'Haddad'],
    ['no name', ''],
  ])('suggests nobody for %s', (_, person) => {
    expect(matchAuthor(person, paper('Rana Haddad', 'Karim Saad'))).toEqual({
      kind: 'UNCLEAR',
      position: null,
    });
  });

  it('tells names apart by vowel signs that are not accents', () => {
    expect(matchAuthor('रीमा कुमारी', paper('राम कुमार')).kind).toBe('UNCLEAR');
  });

  it('sends a name the paper has twice to a person', () => {
    expect(
      matchAuthor('Rana Haddad', paper('Rana Haddad', 'Haddad Rana')),
    ).toEqual({ kind: 'UNCLEAR', position: 0 });
  });

  it('suggests nobody when the record has no authors', () => {
    expect(matchAuthor('Rana Haddad', [])).toEqual({
      kind: 'UNCLEAR',
      position: null,
    });
  });

  it('uses the paper’s own positions, not the place in the list', () => {
    expect(
      matchAuthor('Rana Haddad', [{ position: 7, name: 'Rana Haddad' }]),
    ).toEqual({ kind: 'SAME', position: 7 });
  });
});
