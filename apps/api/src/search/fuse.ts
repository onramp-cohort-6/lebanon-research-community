/** Constant of reciprocal rank fusion; 60 is its usual value. */
const K = 60;

/**
 * One list from the results by keyword and by meaning. Each adds 1 / (60 +
 * place) to a paper's score, so one that both found comes before one that only
 * one did. Places are used because the two scores measure different things.
 * Papers with an equal score keep the keyword order.
 */
export function fuse(byKeyword: string[], byMeaning: string[]): string[] {
  const score = new Map<string, number>();
  for (const list of [byKeyword, byMeaning]) {
    list.forEach((id, place) =>
      score.set(id, (score.get(id) ?? 0) + 1 / (K + place + 1)),
    );
  }
  return [...score.keys()].sort((a, b) => score.get(b)! - score.get(a)!);
}
