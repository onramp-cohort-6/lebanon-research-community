/**
 * Typed text as literal text: Prisma passes a case-insensitive `contains` or
 * `equals` to ILIKE without escaping, so `%` and `_` would match anything and
 * a trailing `\` would be an error.
 */
export function literal(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}
