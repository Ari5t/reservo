/** That this tab came from a widget on `origin`; kept in the tab's `sessionStorage`. */
export interface WidgetNote {
  venueId: string;
  origin: string;
  /** The booking last taken to payment in this tab: the only one to report back. */
  bookingId?: string;
}

const KEY = 'reservo.widget';

export function readNote(): WidgetNote | undefined {
  try {
    return (JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as WidgetNote | null) ?? undefined;
  } catch {
    // Storage may be refused; then it is an ordinary visit.
    return undefined;
  }
}

export function writeNote(note: WidgetNote | undefined): void {
  try {
    if (note) sessionStorage.setItem(KEY, JSON.stringify(note));
    else sessionStorage.removeItem(KEY);
  } catch {
    // See above.
  }
}
