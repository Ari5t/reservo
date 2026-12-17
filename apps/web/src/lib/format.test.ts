import { formatDate, formatMoney, formatPeriod, formatTime } from './format';

describe('formatMoney', () => {
  it('formats minor units', () => {
    expect(formatMoney(2400, 'EUR')).toBe('€24');
    expect(formatMoney(5, 'USD')).toBe('$0.05');
  });

  it('drops the fraction for whole amounts only', () => {
    expect(formatMoney(5200, 'EUR')).toBe('€52');
    expect(formatMoney(5250, 'EUR')).toBe('€52.50');
  });
});

describe('formatTime', () => {
  it('shows venue wall time, winter and summer', () => {
    expect(formatTime('2027-01-15T18:00:00Z', 'Europe/Lisbon')).toBe('18:00');
    expect(formatTime('2027-07-15T18:00:00Z', 'Europe/Lisbon')).toBe('19:00');
  });

  it('never shows 24:00 for midnight', () => {
    expect(formatTime('2027-01-15T00:00:00Z', 'Europe/Lisbon')).toBe('00:00');
  });
});

describe('formatDate and formatPeriod', () => {
  it('uses the venue zone for the day', () => {
    expect(formatDate('2027-01-15T23:30:00Z', 'Asia/Tokyo')).toBe('Sat, Jan 16, 2027');
    expect(formatPeriod('2027-01-15T18:00:00Z', '2027-01-15T19:00:00Z', 'Europe/Lisbon')).toBe(
      'Fri, Jan 15, 2027, 18:00–19:00',
    );
  });
});
