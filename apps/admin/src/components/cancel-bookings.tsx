'use client';

import { useTranslations } from 'next-intl';
import {
  createContext,
  type ReactNode,
  use,
  useActionState,
  useEffect,
  useRef,
  useState,
} from 'react';
import { cancelBookingsAction, type CancelState } from '../server/booking-actions';
import { Button, Dialog, TextField } from './solune';

/** `gone`: the booking could no longer be cancelled. A number: how many were cancelled. */
type Result = 'gone' | 'one' | number;

const Report = createContext<(result: Result) => void>(() => undefined);

/**
 * Holds the answer to a cancellation above the list: the row's button is gone once the page has
 * been read again, and the message takes the focus it leaves behind.
 */
export function CancellationResult({ children }: { children: ReactNode }) {
  const t = useTranslations('bookings');
  // A new object each time, so the same answer twice still takes the focus.
  const [answer, setAnswer] = useState<{ result: Result }>();
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (answer) ref.current?.focus();
  }, [answer]);
  const result = answer?.result;
  return (
    <Report value={(next) => setAnswer({ result: next })}>
      <p
        ref={ref}
        role="status"
        tabIndex={-1}
        className={`${answer ? 'mb-4' : ''} mt-0 ${result === 'gone' ? 'text-danger' : 'text-success'}`}
      >
        {result === 'gone' && t('gone')}
        {result === 'one' && t('done')}
        {typeof result === 'number' && t('doneAll', { count: result })}
      </p>
      {children}
    </Report>
  );
}

interface CancelDialogProps {
  venueId: string;
  /** Absent: all of the venue's future bookings. */
  bookingId?: string;
  /** The button that opens the dialog. */
  label: string;
  /** Says what the button acts on, when a page has several with the same text. */
  ariaLabel?: string;
  title: string;
  body: string;
  warning?: string | undefined;
  confirm: string;
}

function CancelForm({
  venueId,
  bookingId,
  body,
  warning,
  confirm,
  close,
}: CancelDialogProps & { close: () => void }) {
  const t = useTranslations('bookings');
  const report = use(Report);
  const [state, formAction, pending] = useActionState<CancelState & { n: number }, FormData>(
    async (previous, data) => {
      const answer = await cancelBookingsAction(venueId, bookingId, data);
      if (!answer.error || answer.error === 'gone') {
        close();
        report(answer.error ? 'gone' : bookingId ? 'one' : (answer.cancelled ?? 0));
      }
      return { ...answer, n: previous.n + 1 };
    },
    { n: 0 },
  );
  const { error } = state;
  const message =
    error === 'unavailable' && !bookingId
      ? t('timedOut')
      : error && error !== 'reason' && error !== 'gone'
        ? t(`errors.${error}`)
        : undefined;
  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <p className="m-0">{body}</p>
      {warning && <p className="m-0 font-medium text-danger">{warning}</p>}
      {message && (
        <p role="alert" className="m-0 text-danger">
          {message}
        </p>
      )}
      <TextField
        key={state.n}
        label={t('reason')}
        name="reason"
        description={t('reasonHint')}
        defaultValue={state.reason ?? ''}
        isRequired
        isInvalid={error === 'reason'}
        errorMessage={t('reasonError')}
      />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onPress={close}>
          {t('keep')}
        </Button>
        <Button type="submit" variant="danger" isPending={pending}>
          {confirm}
        </Button>
      </div>
    </form>
  );
}

export function CancelDialog(props: CancelDialogProps) {
  return (
    <Dialog
      title={props.title}
      trigger={
        <Button
          variant={props.bookingId ? 'secondary' : 'danger'}
          {...(props.ariaLabel && { 'aria-label': props.ariaLabel })}
        >
          {props.label}
        </Button>
      }
    >
      {(close) => <CancelForm {...props} close={close} />}
    </Dialog>
  );
}
