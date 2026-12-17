import { BadRequestException } from '@nestjs/common';

export interface Cursor {
  createdAt: Date;
  id: string;
}

export interface StartCursor {
  startsAt: Date;
  id: string;
}

/** Keyset cursor over `(created_at, id)`: base64url of `createdAt|id`. */
export const encodeCursor = ({ createdAt, id }: Cursor): string => pack(createdAt, id);

export function decodeCursor(cursor: string): Cursor {
  const [at, id] = unpack(cursor);
  return { createdAt: at, id };
}

/** The owner list's keyset cursor over `(lower(period), id)`, in its own space of values. */
export const encodeStartCursor = ({ startsAt, id }: StartCursor): string => pack(startsAt, id);

export function decodeStartCursor(cursor: string): StartCursor {
  const [at, id] = unpack(cursor);
  return { startsAt: at, id };
}

const pack = (at: Date, id: string) =>
  Buffer.from(`${at.toISOString()}|${id}`).toString('base64url');

function unpack(cursor: string): [Date, string] {
  const [at, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
  if (
    !at ||
    !id ||
    !/^[0-9a-f-]{36}$/.test(id) ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(at)
  ) {
    throw new BadRequestException({
      statusCode: 400,
      message: 'Validation failed',
      errors: [{ field: 'cursor', message: 'Invalid cursor' }],
    });
  }
  return [new Date(at), id];
}
