import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { WidgetFrame } from '../../components/widget-frame';

export default async function EmbedLayout({ children }: { children: ReactNode }) {
  const origin = (await headers()).get('x-embed-origin');
  return (
    <main className="p-3">
      <WidgetFrame origin={origin}>{children}</WidgetFrame>
    </main>
  );
}
