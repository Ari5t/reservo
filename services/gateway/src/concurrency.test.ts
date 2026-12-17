import { Limiter } from './concurrency.js';

test('never runs more than max tasks at once, and runs all of them', async () => {
  const limiter = new Limiter(3);
  let running = 0;
  let peak = 0;
  const task = async (i: number) => {
    running += 1;
    peak = Math.max(peak, running);
    await new Promise((r) => setTimeout(r, 5));
    running -= 1;
    return i;
  };
  const results = await Promise.all(
    Array.from({ length: 20 }, (_, i) => limiter.run(() => task(i))),
  );
  expect(results).toEqual(Array.from({ length: 20 }, (_, i) => i));
  expect(peak).toBe(3);
});

test('a failing task frees its slot', async () => {
  const limiter = new Limiter(1);
  await expect(limiter.run(() => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
  await expect(limiter.run(() => Promise.resolve('ok'))).resolves.toBe('ok');
});
