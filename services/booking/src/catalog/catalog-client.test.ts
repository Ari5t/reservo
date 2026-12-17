import { jest } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { HttpException } from '@nestjs/common';
import { CatalogClient } from './catalog-client.js';

const [venueId, serviceId, resourceId] = [randomUUID(), randomUUID(), randomUUID()];
const startsAt = new Date('2027-01-15T18:00:00Z');
const body = (slots: object[]) => ({
  venueId,
  serviceId,
  timeZone: 'Europe/Lisbon',
  currency: 'EUR',
  slots,
});
const slot = {
  resourceId,
  start: '2027-01-15T19:00:00+01:00',
  end: '2027-01-15T20:00:00+01:00',
  price: 2400,
};

const json = (status: number, data: unknown) =>
  Promise.resolve(new Response(JSON.stringify(data), { status }));
const clientFor = (fetchFn: typeof fetch, timeoutMs?: number) =>
  new CatalogClient('http://catalog', fetchFn, timeoutMs);
const find = (client: CatalogClient) => client.findSlot(venueId, serviceId, resourceId, startsAt);
const failure = async (promise: Promise<unknown>) => {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(HttpException);
  return error as HttpException;
};

test('a matching slot (same instant, other offset) gives end, price and currency', async () => {
  const fetchFn = jest.fn(() => json(200, body([{ ...slot, resourceId: randomUUID() }, slot])));
  const found = await find(clientFor(fetchFn as unknown as typeof fetch));
  expect(found).toEqual({ endsAt: new Date('2027-01-15T19:00:00Z'), price: 2400, currency: 'EUR' });
  const url = new URL(String((fetchFn.mock.calls[0] as unknown[])[0]));
  expect(url.pathname).toBe(`/venues/${venueId}/availability`);
  expect(Object.fromEntries(url.searchParams)).toEqual({
    serviceId,
    resourceId,
    from: '2027-01-14',
    to: '2027-01-16',
  });
});

test('200 without that slot is 409 slot-unavailable', async () => {
  const other = { ...slot, start: '2027-01-15T19:30:00+01:00' };
  const error = await failure(find(clientFor(() => json(200, body([other])))));
  expect(error.getStatus()).toBe(409);
  expect(error.getResponse()).toMatchObject({ type: 'slot-unavailable' });
});

test.each([404, 400])('Catalog %s is 422', async (status) => {
  const error = await failure(find(clientFor(() => json(status, {}))));
  expect(error.getStatus()).toBe(422);
});

test('Catalog 500 and a network error are 503', async () => {
  expect((await failure(find(clientFor(() => json(500, {}))))).getStatus()).toBe(503);
  const down = () => Promise.reject(new TypeError('fetch failed'));
  expect((await failure(find(clientFor(down)))).getStatus()).toBe(503);
});

test('an unusable body is 503', async () => {
  expect((await failure(find(clientFor(() => json(200, { nope: true }))))).getStatus()).toBe(503);
});

test('no answer within the timeout is 503', async () => {
  const hang = ((_url: string, init: RequestInit) =>
    new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(init.signal?.reason));
    })) as unknown as typeof fetch;
  expect((await failure(find(clientFor(hang, 20)))).getStatus()).toBe(503);
});

describe('assertOwner', () => {
  const owns = (client: CatalogClient) => client.assertOwner(venueId, 'Bearer token');

  test('200 passes and forwards the venue path and the caller token', async () => {
    const fetchFn = jest.fn(() => json(200, {}));
    await owns(clientFor(fetchFn as unknown as typeof fetch));
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(new URL(url).pathname).toBe(`/owner/venues/${venueId}`);
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer token');
  });

  test.each([404, 403])('Catalog %s is 404', async (status) => {
    expect((await failure(owns(clientFor(() => json(status, {}))))).getStatus()).toBe(404);
  });

  test('Catalog 500 and a network error are 503', async () => {
    expect((await failure(owns(clientFor(() => json(500, {}))))).getStatus()).toBe(503);
    const down = () => Promise.reject(new TypeError('fetch failed'));
    expect((await failure(owns(clientFor(down)))).getStatus()).toBe(503);
  });

  test('no answer within the timeout is 503', async () => {
    const hang = ((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      })) as unknown as typeof fetch;
    expect((await failure(owns(clientFor(hang, 20)))).getStatus()).toBe(503);
  });
});
