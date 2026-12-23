import type { Venue } from '../emails/render.js';

/** Reads a venue's name and time zone from Catalog's public API (service to service, no token). */
export class CatalogClient {
  constructor(
    private readonly baseUrl: string,
    private readonly fetchFn: typeof fetch = fetch,
    private readonly timeoutMs = 2000,
  ) {}

  /** The venue, or `null` when Catalog says 404 (unknown or no longer public). Anything else unusable throws. */
  async getVenue(venueId: string): Promise<Venue | null> {
    const response = await this.fetchFn(`${this.baseUrl}/venues/${venueId}`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (response.status === 404) {
      await response.body?.cancel();
      return null;
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`catalog answered ${response.status}`);
    }
    const { name, timeZone } = (await response.json()) as { name?: unknown; timeZone?: unknown };
    if (typeof name !== 'string' || typeof timeZone !== 'string') {
      throw new Error('catalog answered an unusable venue');
    }
    return { name, timeZone };
  }
}
