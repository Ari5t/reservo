import { formatDate, formatTime, weekdayName } from './format';

describe('formats', () => {
  it('shows the venue wall time, summer and winter', () => {
    expect(formatTime('2027-01-15T18:00:00Z', 'Europe/Lisbon')).toBe('18:00');
    expect(formatTime('2027-07-15T18:00:00Z', 'Europe/Lisbon')).toBe('19:00');
    expect(formatDate('2027-01-15T23:30:00Z', 'Asia/Tokyo')).toBe('Sat, Jan 16, 2027');
  });

  it('counts weekdays from Monday', () => {
    expect(weekdayName(1)).toBe('Mon');
    expect(weekdayName(7, 'long')).toBe('Sunday');
  });
});
