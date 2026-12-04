import { randomUUID } from 'node:crypto';
import type { KnownEvent } from '@reservo/contracts';
import { newEvent, recordEvent, type PgExecutor } from './record-event.js';

const fakeTx = () => {
  const values = jest.fn().mockResolvedValue(undefined);
  const insert = jest.fn(() => ({ values }));
  return { tx: { insert } as unknown as PgExecutor, insert, values };
};

test('a valid event is inserted with its envelope fields', async () => {
  const { tx, values } = fakeTx();
  const event = newEvent('user.registered', 1, {
    userId: randomUUID(),
    email: 'ann@example.com',
    role: 'client',
  });
  await recordEvent(tx, event);
  expect(values).toHaveBeenCalledWith(
    expect.objectContaining({
      id: event.eventId,
      type: 'user.registered',
      version: 1,
      payload: event,
    }),
  );
});

test('an invalid event throws before any insert', async () => {
  const { tx, insert } = fakeTx();
  const event = newEvent('user.registered', 1, {
    email: 'ann@example.com',
    role: 'client',
  } as never);
  await expect(recordEvent(tx, event as KnownEvent)).rejects.toThrow(/userId/);
  expect(insert).not.toHaveBeenCalled();
});
