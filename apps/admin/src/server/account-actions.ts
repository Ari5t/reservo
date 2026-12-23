'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { text } from './form';
import { callGateway } from './gateway';
import { refusal, type Refusal } from './refusal';

export interface AccountState {
  error?: Refusal;
}

async function change(
  data: FormData,
  path: '/users' | '/staff',
  route: '/admin/users/{id}/block' | '/admin/users/{id}/unblock' | '/admin/staff/{id}/deactivate',
): Promise<AccountState> {
  // The id comes from the browser.
  const id = z.guid().parse(text(data, 'id'));
  const outcome = await callGateway((api) => api.POST(route, { params: { path: { id } } }));
  if (outcome.kind !== 'ok') return { error: refusal(outcome.kind, path) };
  revalidatePath(path);
  return {};
}

export async function blockUserAction(_previous: AccountState, data: FormData) {
  return change(data, '/users', '/admin/users/{id}/block');
}

export async function unblockUserAction(_previous: AccountState, data: FormData) {
  return change(data, '/users', '/admin/users/{id}/unblock');
}

export async function deactivateStaffAction(_previous: AccountState, data: FormData) {
  return change(data, '/staff', '/admin/staff/{id}/deactivate');
}
