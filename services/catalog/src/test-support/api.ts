import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { RunningApp } from './harness.js';

/** Small helpers for building a venue through the owner API. */
export function ownerApi(app: RunningApp, ownerId = randomUUID()) {
  const auth = async () => `Bearer ${await app.token(ownerId)}`;
  const send = async (
    method: 'post' | 'patch' | 'put' | 'delete' | 'get',
    path: string,
    body?: object,
  ) => {
    const req = request(app.url)
      [method](path)
      .set('Authorization', await auth());
    return body ? req.send(body) : req;
  };
  return {
    ownerId,
    send,
    async venue(overrides: object = {}) {
      const res = await send('post', '/venues', {
        name: 'Padel Club',
        category: 'padel',
        timeZone: 'Europe/Lisbon',
        currency: 'EUR',
        ...overrides,
      });
      if (res.status !== 201) throw new Error(`venue: ${res.status} ${JSON.stringify(res.body)}`);
      return res.body as { id: string; revision: number };
    },
    /** A new venue is pending; a moderator's approval makes it public and bumps its revision. */
    async approve(venueId: string) {
      const res = await request(app.url)
        .post(`/admin/venues/${venueId}/approve`)
        .set('Authorization', `Bearer ${await app.token(randomUUID(), 'moderator')}`);
      if (res.status !== 200) throw new Error(`approve: ${res.status} ${JSON.stringify(res.body)}`);
    },
    async resource(venueId: string, name = 'Court 1', attributes: object = {}) {
      const res = await send('post', `/venues/${venueId}/resources`, { name, attributes });
      if (res.status !== 201)
        throw new Error(`resource: ${res.status} ${JSON.stringify(res.body)}`);
      return res.body as { id: string };
    },
    async service(venueId: string, resourceIds: string[], overrides: object = {}) {
      const res = await send('post', `/venues/${venueId}/services`, {
        name: 'Padel 90',
        durationMinutes: 90,
        capacity: 4,
        basePrice: 42000,
        resourceIds,
        ...overrides,
      });
      if (res.status !== 201) throw new Error(`service: ${res.status} ${JSON.stringify(res.body)}`);
      return res.body as { id: string };
    },
    async hours(venueId: string, start = '08:00', end = '22:00') {
      const hours = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, start, end }));
      const res = await send('put', `/venues/${venueId}/opening-hours`, { hours });
      if (res.status !== 200) throw new Error(`hours: ${res.status} ${JSON.stringify(res.body)}`);
    },
  };
}
