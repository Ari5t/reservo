/** A text field of a submitted form; anything else is empty. */
export const text = (data: FormData, name: string): string => {
  const value = data.get(name);
  return typeof value === 'string' ? value : '';
};

/** The header that makes a repeated create answer like the first. */
export const idempotency = (data: FormData) => ({
  header: { 'Idempotency-Key': text(data, 'idempotencyKey') },
});

/**
 * `attributes` with the keys a form owns replaced and every other key kept: the gateway replaces the
 * whole object. A key left undefined or empty is dropped.
 */
export const mergeAttributes = (
  attributes: Record<string, unknown>,
  owned: Record<string, unknown>,
): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries({ ...attributes, ...owned }).filter(([, v]) => v !== undefined && v !== ''),
  );
