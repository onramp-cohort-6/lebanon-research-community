/**
 * Whether a person is one of a paper's authors, from the names alone
 * (task-115, docs/DATABASE_DESIGN.md section 12). Only the same full name is
 * accepted without a person; anything else only suggests an author.
 */
export type AuthorMatch =
  | { kind: 'SAME'; position: number }
  | { kind: 'UNCLEAR'; position: number | null }; // the closest author, or nobody

/**
 * Lower-cased words without accents, hyphens or punctuation, in any order.
 * Only marks shared by scripts are accents (Script=Inherited); the vowel signs
 * of Devanagari and others are marks too, and part of the name.
 */
function words(name: string): string[] {
  return name
    .normalize('NFKD')
    .replace(/\p{Script=Inherited}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}\p{M}]+/u)
    .filter(Boolean)
    .sort();
}

/** One character, also when it takes two UTF-16 units. */
const isInitial = (word: string) => [...word].length === 1;

/** "m" fits "mohamad"; so does a spelling one letter off, in a long word. */
function fits(a: string, b: string): boolean {
  if (isInitial(a) || isInitial(b)) return [...a][0] === [...b][0];
  return Math.min(a.length, b.length) >= 4 && oneEditApart(a, b);
}

function oneEditApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [restA, restB] = [a.slice(i), b.slice(i)];
  return (
    restA.slice(1) === restB.slice(1) ||
    restA.slice(1) === restB ||
    restA === restB.slice(1)
  );
}

/** Every word of the shorter name has its own word in the longer one. */
function isClose(a: string[], b: string[]): boolean {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  const left = [...long];
  let whole = 0; // full words that fit: initials alone say nothing
  // The same words first, so a similar one never takes another's place
  const rest = short.filter((word) => {
    const at = left.indexOf(word);
    if (at < 0) return true;
    left.splice(at, 1);
    if (!isInitial(word)) whole++;
    return false;
  });
  for (const word of rest.sort((x, y) => y.length - x.length)) {
    const at = left.findIndex((other) => fits(word, other));
    if (at < 0) return false;
    if (!isInitial(word) && !isInitial(left[at]!)) whole++;
    left.splice(at, 1);
  }
  return short.length >= 2 && whole >= 1;
}

export function matchAuthor(
  personName: string,
  authors: { position: number; name: string }[],
): AuthorMatch {
  const person = words(personName);
  const names = authors.map(({ position, name }) => ({
    position,
    words: words(name),
  }));
  const same = names.filter((a) => a.words.join(' ') === person.join(' '));
  // "R. Haddad" is the same text for Rana and for Rami: two full words needed
  const isFullName = person.filter((word) => !isInitial(word)).length >= 2;
  if (same.length === 1 && isFullName) {
    return { kind: 'SAME', position: same[0]!.position };
  }
  const closest = same[0] ?? names.find((a) => isClose(person, a.words));
  return { kind: 'UNCLEAR', position: closest?.position ?? null };
}
