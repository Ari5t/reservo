import { totals } from './stats';

describe('totals', () => {
  it('is zero without venues', () => {
    expect(totals([])).toEqual({ confirmed: 0, cancelled: 0, revenue: [] });
  });

  it('adds counts, and amounts only within a currency', () => {
    const venue = (confirmed: number, currency: string, amount: number) => ({
      confirmed,
      cancelled: 1,
      revenue: [{ currency, amount }],
    });
    expect(totals([venue(2, 'EUR', 8000), venue(1, 'UAH', 90000), venue(1, 'EUR', 500)])).toEqual({
      confirmed: 4,
      cancelled: 3,
      revenue: [
        { currency: 'EUR', amount: 8500 },
        { currency: 'UAH', amount: 90000 },
      ],
    });
  });
});
