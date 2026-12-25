'use client';

import { ErrorMessage } from '../components/error-message';
import { PlainPage } from '../components/plain-page';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <PlainPage>
      <ErrorMessage reset={reset} />
    </PlainPage>
  );
}
