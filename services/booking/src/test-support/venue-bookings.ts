import { randomUUID } from 'node:crypto';
import type { Infra } from './harness.js';

/** Inserts a one-hour booking straight into the table; `start` is an ISO instant. */
export async function insertBooking(
  infra: Infra,
  venueId: string,
  start: string,
  { status = 'confirmed', userId = randomUUID() as string } = {},
): Promise<string> {
  const end = new Date(Date.parse(start) + 3_600_000).toISOString();
  const { rows } = await infra.admin.query(
    `INSERT INTO bookings (user_id, venue_id, service_id, resource_id, period, status, price,
       currency, idempotency_key, request_hash, created_at, updated_at)
     VALUES ($1, $2, $2, $3, tstzrange($4, $5), $6, 2400, 'EUR', $7, 'h', now(), now())
     RETURNING id`,
    [userId, venueId, randomUUID(), start, end, status, randomUUID()],
  );
  return rows[0].id;
}

export const bookingRow = async (infra: Infra, id: string) =>
  (await infra.admin.query('SELECT * FROM bookings WHERE id = $1', [id])).rows[0];

/** The data of every `booking.cancelled` recorded. */
export const cancelledEvents = async (infra: Infra) =>
  (
    await infra.admin.query(
      `SELECT payload->'data' AS data FROM outbox WHERE type = 'booking.cancelled'`,
    )
  ).rows.map((r) => r.data as Record<string, string>);
