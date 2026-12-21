import { createHmac, timingSafeEqual } from 'node:crypto';
import { emailCategorySchema, type EmailCategory } from '@repo/contracts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mac(payload: string, secret: string): Buffer {
  return createHmac('sha256', secret).update(payload).digest();
}

/**
 * A link that turns one category off for one person. It does not expire (an
 * old email must still unsubscribe); changing the secret invalidates them all.
 */
export function signUnsubscribe(
  userId: string,
  category: EmailCategory,
  secret: string,
): string {
  const payload = `${userId}.${category}`;
  return `${Buffer.from(payload).toString('base64url')}.${mac(payload, secret).toString('base64url')}`;
}

/** Null for anything that is not a token we signed. Never throws. */
export function verifyUnsubscribe(
  token: string,
  secret: string,
): { userId: string; category: EmailCategory } | null {
  const parts = token.split('.');
  const [encodedPayload, encodedMac] = parts;
  if (parts.length !== 2 || !encodedPayload || !encodedMac) return null;
  const payload = Buffer.from(encodedPayload, 'base64url').toString('utf8');
  const [userId, category, ...rest] = payload.split('.');
  if (rest.length > 0 || !userId || !UUID.test(userId)) return null;
  const parsed = emailCategorySchema.safeParse(category);
  if (!parsed.success) return null;

  const given = Buffer.from(encodedMac, 'base64url');
  const expected = mac(payload, secret);
  if (given.length !== expected.length) return null;
  if (!timingSafeEqual(given, expected)) return null;
  return { userId, category: parsed.data };
}
