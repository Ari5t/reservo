interface VenueStats {
  confirmed: number;
  cancelled: number;
  revenue: { currency: string; amount: number }[];
}

/** All venues together. Amounts are summed only within one currency. */
export function totals(venues: VenueStats[]): VenueStats {
  const revenue = new Map<string, number>();
  for (const { currency, amount } of venues.flatMap((venue) => venue.revenue)) {
    revenue.set(currency, (revenue.get(currency) ?? 0) + amount);
  }
  return {
    confirmed: venues.reduce((sum, venue) => sum + venue.confirmed, 0),
    cancelled: venues.reduce((sum, venue) => sum + venue.cancelled, 0),
    revenue: [...revenue].map(([currency, amount]) => ({ currency, amount })),
  };
}
