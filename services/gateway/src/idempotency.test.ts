import {
  type ClientResponse,
  COMPLETED_TTL_SECONDS,
  fingerprint,
  Idempotency,
  type IdempotencyStore,
  VALID_KEY,
} from './idempotency.js';

class MemoryStore implements IdempotencyStore {
  readonly data = new Map<string, { value: string; ttl: number }>();
  async reserve(key: string, value: string, ttl: number) {
    if (this.data.has(key)) return false;
    this.data.set(key, { value, ttl });
    return true;
  }
  async get(key: string) {
    return this.data.get(key)?.value ?? null;
  }
  async put(key: string, value: string, ttl: number) {
    this.data.set(key, { value, ttl });
  }
  async delete(key: string) {
    this.data.delete(key);
  }
}

const ok: ClientResponse = {
  status: 201,
  headers: { 'content-type': 'application/json' },
  body: Buffer.from('{"id":"u1"}'),
};
const print = fingerprint('POST', '/auth/register', Buffer.from('{"email":"a@b.c"}'));

let store: MemoryStore;
let idem: Idempotency;
beforeEach(() => {
  store = new MemoryStore();
  idem = new Idempotency(store, 40);
});

test('first use reserves with the lock TTL', async () => {
  const begun = await idem.begin('ip:1.2.3.4', 'k1', print);
  expect(begun.kind).toBe('reserved');
  expect([...store.data.values()][0]?.ttl).toBe(40);
});

test('a repeat while in progress is in-progress', async () => {
  await idem.begin('ip:1.2.3.4', 'k1', print);
  expect((await idem.begin('ip:1.2.3.4', 'k1', print)).kind).toBe('in-progress');
});

test('a completed response is replayed for 24 h with the replay header', async () => {
  const begun = await idem.begin('ip:1.2.3.4', 'k1', print);
  if (begun.kind !== 'reserved') throw new Error('expected reserved');
  await idem.complete(begun.storeKey, print, ok);
  expect(store.data.get(begun.storeKey)?.ttl).toBe(COMPLETED_TTL_SECONDS);
  const again = await idem.begin('ip:1.2.3.4', 'k1', print);
  expect(again).toEqual({
    kind: 'replay',
    response: { ...ok, headers: { ...ok.headers, 'idempotent-replayed': 'true' } },
  });
});

test('a different body (fingerprint) is a mismatch, in progress or completed', async () => {
  const other = fingerprint('POST', '/auth/register', Buffer.from('{"email":"x@y.z"}'));
  const begun = await idem.begin('ip:1.2.3.4', 'k1', print);
  expect((await idem.begin('ip:1.2.3.4', 'k1', other)).kind).toBe('mismatch');
  if (begun.kind !== 'reserved') throw new Error('expected reserved');
  await idem.complete(begun.storeKey, print, ok);
  expect((await idem.begin('ip:1.2.3.4', 'k1', other)).kind).toBe('mismatch');
});

test('a 5xx response releases the key so a retry runs again', async () => {
  const begun = await idem.begin('ip:1.2.3.4', 'k1', print);
  if (begun.kind !== 'reserved') throw new Error('expected reserved');
  await idem.complete(begun.storeKey, print, { ...ok, status: 503 });
  expect((await idem.begin('ip:1.2.3.4', 'k1', print)).kind).toBe('reserved');
});

test('keys are scoped per caller and hashed', async () => {
  await idem.begin('user:a', 'k1', print);
  expect((await idem.begin('user:b', 'k1', print)).kind).toBe('reserved');
  expect([...store.data.keys()].every((key) => !key.includes('k1'))).toBe(true);
});

test('fingerprint covers method, path with query and body', () => {
  const body = Buffer.from('{}');
  const base = fingerprint('POST', '/a', body);
  expect(fingerprint('POST', '/a?x=1', body)).not.toBe(base);
  expect(fingerprint('PUT', '/a', body)).not.toBe(base);
  expect(fingerprint('POST', '/a', Buffer.from('{ }'))).not.toBe(base);
  expect(fingerprint('POST', '/a', body)).toBe(base);
});

test('valid keys are 1-255 printable ASCII characters', () => {
  expect(VALID_KEY.test('k')).toBe(true);
  expect(VALID_KEY.test('x'.repeat(255))).toBe(true);
  expect(VALID_KEY.test('')).toBe(false);
  expect(VALID_KEY.test('x'.repeat(256))).toBe(false);
  expect(VALID_KEY.test('ключ')).toBe(false);
  expect(VALID_KEY.test('a\nb')).toBe(false);
});
