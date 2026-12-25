import { BadRequestException } from '@nestjs/common';

/** How a page is ordered; `match` is the best match for the words first. */
export type CatalogOrder = 'match' | 'new' | 'cited';

/** Where a page ends: its order, and the last paper's sort key and id. */
export interface CatalogCursor {
  order: CatalogOrder;
  key: number;
  id: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function encodeCatalogCursor({ order, key, id }: CatalogCursor): string {
  return Buffer.from(JSON.stringify([order, key, id])).toString('base64url');
}

/** A cursor belongs to the order it was made for: any other is a 400. */
export function decodeCatalogCursor(
  value: string | undefined,
  order: CatalogOrder,
): CatalogCursor | null {
  if (!value) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(value, 'base64url').toString());
  } catch {
    throw new BadRequestException('Invalid cursor');
  }
  if (
    !Array.isArray(parsed) ||
    parsed.length !== 3 ||
    parsed[0] !== order ||
    typeof parsed[1] !== 'number' ||
    !Number.isFinite(parsed[1]) ||
    typeof parsed[2] !== 'string' ||
    !UUID.test(parsed[2])
  ) {
    throw new BadRequestException('Invalid cursor');
  }
  return { order, key: parsed[1], id: parsed[2] };
}
