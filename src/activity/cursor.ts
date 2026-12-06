import { isUUID } from 'class-validator';
import type { Cursor } from './interfaces/cursor.interface';

/** Opaque to callers; carries no gym, so a cursor is useless outside its own scope. */
export function encodeCursor(c: Cursor): string {
  return Buffer.from(JSON.stringify([c.occurredAt.toISOString(), c.id])).toString('base64url');
}

export function decodeCursor(text: string): Cursor | undefined {
  try {
    const [at, id] = JSON.parse(Buffer.from(text, 'base64url').toString('utf8')) as [string, string];
    const occurredAt = new Date(at);
    if (Number.isNaN(occurredAt.getTime()) || !isUUID(id, 'loose')) return undefined;
    return { occurredAt, id };
  } catch {
    return undefined;
  }
}
