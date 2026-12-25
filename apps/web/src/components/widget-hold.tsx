'use client';

import { useEffect } from 'react';
import { readNote, writeNote } from '../lib/widget-note';

/** On the payment page of a tab that came from a widget: this is the booking to report back. */
export function WidgetHold({ venueId, bookingId }: { venueId: string; bookingId: string }) {
  useEffect(() => {
    const note = readNote();
    if (note?.venueId === venueId) writeNote({ ...note, bookingId });
  }, [venueId, bookingId]);
  return null;
}
