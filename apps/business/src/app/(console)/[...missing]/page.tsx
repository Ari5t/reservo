import { notFound } from 'next/navigation';

/** An address no page has: the not-found page inside the console frame, not the bare one. */
export default function MissingPage() {
  notFound();
}
