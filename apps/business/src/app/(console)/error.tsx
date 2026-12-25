'use client';

import { ErrorMessage } from '../../components/error-message';

/** A failed page keeps the console frame. */
export default function ConsoleError({ reset }: { error: Error; reset: () => void }) {
  return <ErrorMessage reset={reset} />;
}
