import { cookies } from 'next/headers';
import { loginAction } from './auth-actions';
import { callGateway } from './gateway';

jest.mock('next/headers', () => ({ cookies: jest.fn() }));
jest.mock('next/navigation', () => ({ redirect: jest.fn() }));
jest.mock('./gateway', () => ({ callGateway: jest.fn() }));
jest.mock('./hold', () => ({ holdSlot: jest.fn() }));

const form = () => {
  const data = new FormData();
  data.set('email', 'ann@example.com');
  data.set('password', 'correct-horse');
  return data;
};

describe('loginAction', () => {
  it.each([
    ['forbidden', 'not-allowed'],
    ['unauthorized', 'credentials'],
    ['unavailable', 'unavailable'],
  ])('a %s answer shows %s, keeps the email and sets no cookie', async (kind, error) => {
    jest.mocked(callGateway).mockResolvedValue({ kind } as never);
    await expect(loginAction({}, form())).resolves.toEqual({ error, email: 'ann@example.com' });
    expect(cookies).not.toHaveBeenCalled();
  });
});
