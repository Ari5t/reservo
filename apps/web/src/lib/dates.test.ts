import { dateWindow, resolveDate } from './dates';

describe('dateWindow', () => {
  // 2027-01-15T23:30Z is already the 16th in Tokyo and still the 15th in Lisbon.
  const now = new Date('2027-01-15T23:30:00Z');

  it('starts on the venue-local day', () => {
    expect(dateWindow('Europe/Lisbon', now).min).toBe('2027-01-15');
    expect(dateWindow('Asia/Tokyo', now).min).toBe('2027-01-16');
  });

  it('spans the 14-day availability window', () => {
    expect(dateWindow('Europe/Lisbon', now).max).toBe('2027-01-28');
  });
});

describe('resolveDate', () => {
  const window = { min: '2027-01-15', max: '2027-01-28' };

  it('keeps a date inside the window', () => {
    expect(resolveDate('2027-01-20', window)).toBe('2027-01-20');
    expect(resolveDate('2027-01-28', window)).toBe('2027-01-28');
  });

  it.each(['2027-01-14', '2027-01-29', '2027-02-31', 'tomorrow', '', undefined])(
    'falls back to today for %j',
    (value) => {
      expect(resolveDate(value, window)).toBe('2027-01-15');
    },
  );
});
