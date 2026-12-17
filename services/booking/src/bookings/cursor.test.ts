import { randomUUID } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import { decodeCursor, decodeStartCursor, encodeCursor, encodeStartCursor } from './cursor.js';

test('a cursor round-trips', () => {
  const cursor = { createdAt: new Date('2027-01-10T12:00:00.123Z'), id: randomUUID() };
  expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
});

test.each([
  '',
  'not-base64!',
  Buffer.from('x|y').toString('base64url'),
  Buffer.from(`2027-01-10|${randomUUID()}`).toString('base64url'),
])('a bad cursor %j is 400', (cursor) => {
  expect(() => decodeCursor(cursor)).toThrow(BadRequestException);
});

test('a start cursor round-trips and a bad one is 400', () => {
  const cursor = { startsAt: new Date('2027-01-15T18:00:00.000Z'), id: randomUUID() };
  expect(decodeStartCursor(encodeStartCursor(cursor))).toEqual(cursor);
  expect(() => decodeStartCursor('junk')).toThrow(BadRequestException);
});
