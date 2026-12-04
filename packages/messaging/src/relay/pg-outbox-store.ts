import type pg from 'pg';
import type { OutboxMessage, OutboxStore } from './ports.js';

/** OutboxStore on node-postgres. Raw SQL because Drizzle has no SKIP LOCKED builder. */
export class PgOutboxStore implements OutboxStore {
  constructor(private readonly pool: pg.Pool) {}

  async publishBatch(
    limit: number,
    publish: (messages: OutboxMessage[]) => Promise<void>,
  ): Promise<number> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query<OutboxMessage>(
        `SELECT id, type, payload FROM outbox
          WHERE published_at IS NULL
          ORDER BY seq
          LIMIT $1
          FOR UPDATE SKIP LOCKED`,
        [limit],
      );
      if (rows.length === 0) {
        await client.query('COMMIT');
        return 0;
      }
      const ids = rows.map((r) => r.id);
      try {
        await publish(rows);
      } catch (error) {
        await client.query('ROLLBACK');
        await this.pool.query(
          'UPDATE outbox SET attempts = attempts + 1, last_error = $2 WHERE id = ANY($1::uuid[])',
          [ids, (error instanceof Error ? error.message : String(error)).slice(0, 500)],
        );
        throw error;
      }
      await client.query('UPDATE outbox SET published_at = now() WHERE id = ANY($1::uuid[])', [
        ids,
      ]);
      await client.query('COMMIT');
      return rows.length;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }
}
