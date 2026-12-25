'use client';

import { useTranslations } from 'next-intl';
import { createContext, type ReactNode, use, useEffect, useRef, useState } from 'react';
import { cancelBookingAction } from '../server/booking-actions';
import { FormError } from './messages';
import { Button, Dialog, TextField } from './solune';
import { useForm } from './use-form';

/** `gone`: the booking could no longer be cancelled. */
type Result = 'done' | 'gone';

const Report = createContext<(result: Result) => void>(() => undefined);

/**
 * Holds the answer to a cancellation above the list: the row's button is gone once the page has
 * been read again, and the message takes the focus it leaves behind.
 */
export function CancellationResult({ children }: { children: ReactNode }) {
  const t = useTranslations('venueBookings');
  // A new object each time, so the same answer twice still takes the focus.
  const [answer, setAnswer] = useState<{ result: Result }>();
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (answer) ref.current?.focus();
  }, [answer]);
  return (
    <Report value={(result) => setAnswer({ result })}>
      <p
        ref={ref}
        role="status"
        tabIndex={-1}
        className={`${answer ? 'mb-4' : ''} mt-0 ${answer?.result === 'gone' ? 'text-danger' : 'text-success'}`}
      >
        {answer && t(answer.result)}
      </p>
      {children}
    </Report>
  );
}

interface CancelBookingProps {
  venueId: string;
  bookingId: string;
  /** Says which booking, in the button's name and in the dialog. */
  summary: string;
}

function CancelForm({
  venueId,
  bookingId,
  summary,
  close,
}: CancelBookingProps & { close: () => void }) {
  const t = useTranslations('venueBookings');
  const report = use(Report);
  const form = useForm(async (data) => {
    const answer = await cancelBookingAction(venueId, bookingId, data);
    const gone = answer.error === 'changed';
    if (gone || (!answer.error && !answer.fields)) {
      close();
      report(gone ? 'gone' : 'done');
    }
    return answer;
  });
  return (
    <form action={form.formAction} className="flex flex-col gap-4" noValidate>
      <p className="m-0">{t('cancelBody', { booking: summary })}</p>
      <FormError error={form.error} />
      <TextField
        key={form.n}
        label={t('reason')}
        name="reason"
        defaultValue={form.value('reason')}
        isRequired
        isInvalid={form.invalid('reason')}
        errorMessage={t('reasonError')}
      />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onPress={close}>
          {t('keep')}
        </Button>
        <Button type="submit" variant="danger" isPending={form.pending}>
          {t('cancelConfirm')}
        </Button>
      </div>
    </form>
  );
}

export function CancelBooking(props: CancelBookingProps) {
  const t = useTranslations('venueBookings');
  return (
    <Dialog
      title={t('cancelTitle')}
      trigger={
        <Button
          variant="secondary"
          size="sm"
          aria-label={t('cancelLabel', { booking: props.summary })}
        >
          {t('cancel')}
        </Button>
      }
    >
      {(close) => <CancelForm {...props} close={close} />}
    </Dialog>
  );
}
