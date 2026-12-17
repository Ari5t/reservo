'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { cancelBookingAction, type CancelState } from '../server/booking-actions';
import { Button, Dialog, toastQueue } from './solune';

export function CancelBooking({ bookingId }: { bookingId: string }) {
  const t = useTranslations('cancel');
  const [state, formAction, pending] = useActionState<CancelState, FormData>(
    async (previous, data) => {
      const result = await cancelBookingAction(previous, data);
      // Shown here, not in an effect: a cancelled booking drops this component from the list.
      if (!result.error) toastQueue.add({ title: t('done'), tone: 'success' });
      return result;
    },
    {},
  );
  return (
    <Dialog title={t('title')} trigger={<Button variant="secondary">{t('cancel')}</Button>}>
      {(close) => (
        <form action={formAction} className="flex flex-col gap-4">
          <input type="hidden" name="bookingId" value={bookingId} />
          <p className="m-0">{t('question')}</p>
          {state.error && (
            <p role="alert" className="m-0 text-danger">
              {state.error === 'cannot-cancel' ? t('cannotCancel') : t('unavailable')}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onPress={close}>
              {t('keep')}
            </Button>
            <Button type="submit" variant="danger" isPending={pending}>
              {t('confirm')}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
