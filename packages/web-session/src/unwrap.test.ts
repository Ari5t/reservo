import { redirect } from 'next/navigation.js';
import { unwrap } from './unwrap.js';

jest.mock('next/navigation.js', () => ({
  forbidden: jest.fn(() => {
    throw new Error('FORBIDDEN');
  }),
  notFound: jest.fn(() => {
    throw new Error('NOT_FOUND');
  }),
  redirect: jest.fn((url: string) => {
    throw new Error(`REDIRECT ${url}`);
  }),
}));

describe('unwrap', () => {
  it('returns the data', () => {
    expect(unwrap({ kind: 'ok', data: 1, status: 200 }, '/x')).toBe(1);
  });
  it('shows the forbidden page for a wrong role, not sign-in', () => {
    expect(() => unwrap({ kind: 'forbidden' }, '/bookings')).toThrow('FORBIDDEN');
    expect(redirect).not.toHaveBeenCalled();
  });
  it('sends a lost session to sign-in', () => {
    expect(() => unwrap({ kind: 'unauthorized' }, '/bookings')).toThrow(
      'REDIRECT /login?next=%2Fbookings',
    );
  });
  it('shows not-found and throws on unavailable', () => {
    expect(() => unwrap({ kind: 'not-found' }, '/x')).toThrow('NOT_FOUND');
    expect(() => unwrap({ kind: 'unavailable' }, '/x')).toThrow('gateway is unavailable');
  });
});
