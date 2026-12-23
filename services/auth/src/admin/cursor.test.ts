import { BadRequestException } from '@nestjs/common';
import { decodeCursor, encodeCursor } from './cursor.js';

test('a cursor round-trips', () => {
  const cursor = { createdAt: new Date(), id: '0b0f6c3e-7f0a-4f0e-9d1c-1f6a2b3c4d5e' };
  expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
});

test('a forged cursor is 400', () => {
  for (const cursor of ['', 'abc', Buffer.from('yesterday|x').toString('base64url')]) {
    expect(() => decodeCursor(cursor)).toThrow(BadRequestException);
  }
});
