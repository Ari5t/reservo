import { forwardedIp } from './forwarded';

const headers = (init: Record<string, string>) => new Headers(init);

describe('forwardedIp', () => {
  it('takes the first hop of x-forwarded-for', () => {
    expect(forwardedIp(headers({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }))).toBe(
      '203.0.113.7',
    );
  });

  it('falls back to x-real-ip', () => {
    expect(forwardedIp(headers({ 'x-real-ip': '198.51.100.2' }))).toBe('198.51.100.2');
    expect(forwardedIp(headers({ 'x-forwarded-for': ' ', 'x-real-ip': '198.51.100.2' }))).toBe(
      '198.51.100.2',
    );
  });

  it('returns undefined without either header', () => {
    expect(forwardedIp(headers({}))).toBeUndefined();
  });
});
