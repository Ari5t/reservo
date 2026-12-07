// Compile-time checks, run by `tsc` (typecheck), not by Jest.
import { createApiClient, type paths } from './index.js';

const api = createApiClient({ baseUrl: 'http://localhost:3000' });
type Role = 'client' | 'owner' | 'operator';

export async function checks(): Promise<void> {
  // @ts-expect-error unknown path
  await api.GET('/internal/users');

  // @ts-expect-error register body without password
  await api.POST('/auth/register', { body: { email: 'ann@example.com' } });

  // @ts-expect-error availability needs serviceId, from and to
  await api.GET('/venues/{venueId}/availability', { params: { path: { venueId: 'v' } } });
  const slots = await api.GET('/venues/{venueId}/availability', {
    params: {
      path: { venueId: 'v' },
      query: { serviceId: 's', from: '2027-01-15', to: '2027-01-15' },
    },
  });
  const price: number | undefined = slots.data?.slots[0]?.price;
  void price;

  const { data, error } = await api.GET('/auth/me');
  if (data) {
    const role: Role = data.role;
    const back: typeof data.role = 'owner';
    // @ts-expect-error the response has no passwordHash
    void data.passwordHash;
    void role;
    void back;
  }
  if (error) {
    const status: number = error.status;
    const requestId: string = error.requestId;
    void status;
    void requestId;
  }
}

// The role is exactly the union, not string.
type MeRole = paths['/auth/me']['get']['responses'][200]['content']['application/json']['role'];
export const exact: [MeRole] extends [Role] ? ([Role] extends [MeRole] ? true : false) : false =
  true;
