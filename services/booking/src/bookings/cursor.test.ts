import { randomUUID } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import { decodeCursor, encodeCursor } from './cursor.js';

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
