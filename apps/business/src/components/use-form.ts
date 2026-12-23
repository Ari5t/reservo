'use client';

import { useActionState, useEffect, useState } from 'react';
import type { FormState } from '../server/refusal';

/**
 * A form around a server action. React resets a form after an action, so fields take `n` as their
 * key and `value()` as their default: they remount with what was typed. With `clear`, a success
 * empties the form instead. `idempotencyKey` is new after every answer, so a double submit repeats
 * it and a corrected form does not.
 */
export function useForm(
  action: (data: FormData) => Promise<FormState>,
  { clear = false }: { clear?: boolean } = {},
) {
  const [state, formAction, pending] = useActionState<
    { n: number; answer?: FormState; data?: FormData },
    FormData
  >(async (previous, data) => ({ n: previous.n + 1, answer: await action(data), data }), { n: 0 });
  const [idempotencyKey, setKey] = useState('');
  useEffect(() => setKey(crypto.randomUUID()), [state.n]);

  const { answer, data } = state;
  const failed = Boolean(answer?.error ?? answer?.fields);
  const typed = data && (failed || !clear) ? data : undefined;
  return {
    formAction,
    pending,
    n: state.n,
    idempotencyKey,
    error: answer?.error,
    saved: Boolean(answer) && !failed,
    invalid: (name: string) => answer?.fields?.includes(name) ?? false,
    value: (name: string, initial = '') => (typed ? String(typed.get(name) ?? '') : initial),
    values: (name: string, initial: string[] = []) =>
      typed ? typed.getAll(name).map(String) : initial,
    checked: (name: string, initial = false) => (typed ? typed.has(name) : initial),
  };
}
