import { forwardedIp } from './forwarded.js';

const headers = (init: Record<string, string>) => new Headers(init);

describe('forwardedIp', () => {
  it('takes the last hop of x-forwarded-for, which the proxy in front added', () => {
    expect(forwardedIp(headers({ 'x-forwarded-for': '6.6.6.6, 203.0.113.7' }))).toBe('203.0.113.7');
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
