// Where to go once signing in is done: the sign-in link opens in a new tab and
// a new account fills in the first-visit form, so the page is remembered in
// this browser instead of being passed through every step.

const KEY = 'cedarscholar.return-to';
const LASTS_MS = 60 * 60 * 1000; // long enough for an email and a short form

/**
 * Remembers a page of this site, for an hour. A browser may refuse to store
 * anything: signing in must still work, it just does not lead back here.
 */
export function rememberReturnTo(path: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() }));
  } catch {
    // Nothing to do: returnTo() answers null
  }
}

/** The remembered page, or null. It stays remembered until that page opens. */
export function returnTo(): string | null {
  try {
    const { path, at } = JSON.parse(localStorage.getItem(KEY) ?? '') as {
      path?: unknown;
      at?: unknown;
    };
    const fresh = typeof at === 'number' && Date.now() - at < LASTS_MS;
    // A path of this site only: "//host" would be another one
    return fresh && typeof path === 'string' && /^\/(?![/\\])/.test(path)
      ? path
      : null;
  } catch {
    return null; // nothing remembered, or not ours
  }
}

export function clearReturnTo(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was stored either
  }
}
