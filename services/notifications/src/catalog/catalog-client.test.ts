import { jest } from '@jest/globals';
import { CatalogClient } from './catalog-client.js';

const json = (status: number, data: unknown) =>
  Promise.resolve(new Response(JSON.stringify(data), { status }));
const clientFor = (fetchFn: unknown, timeoutMs?: number) =>
  new CatalogClient('http://catalog', fetchFn as typeof fetch, timeoutMs);

test('200 gives name and time zone', async () => {
  const fetchFn = jest.fn(() =>
    json(200, { id: 'v', name: 'Padel Club', timeZone: 'Europe/Lisbon' }),
  );
  await expect(clientFor(fetchFn).getVenue('v1')).resolves.toEqual({
    name: 'Padel Club',
    timeZone: 'Europe/Lisbon',
  });
  expect(String((fetchFn.mock.calls[0] as unknown[])[0])).toBe('http://catalog/venues/v1');
});

test('404 is null', async () => {
  await expect(clientFor(() => json(404, {})).getVenue('v1')).resolves.toBeNull();
});

test('500, an unusable body and a network error throw', async () => {
  await expect(clientFor(() => json(500, {})).getVenue('v1')).rejects.toThrow('500');
  await expect(clientFor(() => json(200, { nope: 1 })).getVenue('v1')).rejects.toThrow('unusable');
  const down = () => Promise.reject(new TypeError('fetch failed'));
  await expect(clientFor(down).getVenue('v1')).rejects.toThrow('fetch failed');
});

test('no answer within the timeout throws', async () => {
  const hang = (_url: string, init: RequestInit) =>
    new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(init.signal?.reason));
    });
  await expect(clientFor(hang, 20).getVenue('v1')).rejects.toBeDefined();
});
