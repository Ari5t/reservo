import { NotFoundException } from '@nestjs/common';
import { availabilityJson } from '@reservo/contracts';
import { z } from 'zod';
import { ProblemException } from '../common/problem.js';

/** What Catalog offers for one exact slot. */
export interface OfferedSlot {
  endsAt: Date;
  price: number;
  currency: string;
}

const DAY_MS = 86_400_000;
const ownedList = z.object({ items: z.array(z.object({ id: z.uuid(), name: z.string() })) });
const utcDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * Asks Catalog's public availability API whether a slot is offered and free.
 * Service to service: no user token, so it spends none of the user's gateway rate limit.
 */
export class CatalogClient {
  constructor(
    private readonly baseUrl: string,
    private readonly fetchFn: typeof fetch = fetch,
    private readonly timeoutMs = 2000,
  ) {}

  /**
   * The slot starting at `startsAt` for this resource, or a problem exception:
   * 409 not offered, 422 Catalog does not know the venue, service or resource, 503 no usable answer.
   */
  async findSlot(
    venueId: string,
    serviceId: string,
    resourceId: string,
    startsAt: Date,
  ): Promise<OfferedSlot> {
    // The venue's time zone is unknown here, so ask for a UTC day on either side:
    // every time zone's local date of `startsAt` falls inside.
    const query = new URLSearchParams({
      serviceId,
      resourceId,
      from: utcDate(startsAt.getTime() - DAY_MS),
      to: utcDate(startsAt.getTime() + DAY_MS),
    });
    let response: Response;
    try {
      response = await this.fetchFn(`${this.baseUrl}/venues/${venueId}/availability?${query}`, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      throw unavailable();
    }
    if (response.status === 404 || response.status === 400) {
      await response.body?.cancel();
      throw new ProblemException(
        422,
        'unknown-slot-target',
        'The venue, service or resource does not exist or does not fit together.',
      );
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw unavailable();
    }
    const parsed = availabilityJson.safeParse(await response.json().catch(() => undefined));
    if (!parsed.success) throw unavailable();
    const slot = parsed.data.slots.find(
      (s) => s.resourceId === resourceId && Date.parse(s.start) === startsAt.getTime(),
    );
    if (!slot) throw slotUnavailable();
    return { endsAt: new Date(slot.end), price: slot.price, currency: parsed.data.currency };
  }

  /**
   * Passes when Catalog says the caller owns the venue. Catalog answers 404 for a venue that
   * is unknown or not theirs, so 404 and 403 are both a 404 here; anything else is a 503.
   */
  async assertOwner(venueId: string, authorization: string): Promise<void> {
    let response: Response;
    try {
      response = await this.fetchFn(`${this.baseUrl}/owner/venues/${venueId}`, {
        headers: { accept: 'application/json', authorization },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      throw unavailable();
    }
    await response.body?.cancel();
    if (response.ok) return;
    if (response.status === 404 || response.status === 403) throw new NotFoundException();
    throw unavailable();
  }

  /** The caller's venues, archived ones included; 503 when Catalog gives no usable list. */
  async ownedVenues(authorization: string): Promise<{ id: string; name: string }[]> {
    let body: unknown;
    try {
      const response = await this.fetchFn(`${this.baseUrl}/owner/venues`, {
        headers: { accept: 'application/json', authorization },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (!response.ok) await response.body?.cancel();
      else body = await response.json();
    } catch {
      throw unavailable();
    }
    const parsed = ownedList.safeParse(body);
    if (!parsed.success) throw unavailable();
    return parsed.data.items;
  }
}

export const slotUnavailable = () =>
  new ProblemException(409, 'slot-unavailable', 'The slot is not available.');
const unavailable = () =>
  new ProblemException(503, 'catalog-unavailable', 'Availability could not be checked. Try again.');
