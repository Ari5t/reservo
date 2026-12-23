'use client';

import { useTranslations } from 'next-intl';
import { useActionState, useState } from 'react';
import type { VenueDecision } from '../lib/permissions';
import { decideVenueAction, type DecisionState } from '../server/venue-actions';
import { Button, Dialog, TextField } from './solune';

/**
 * Always rendered, also with no decision left: it holds the answer that says somebody else decided,
 * after the page has been read again.
 */
export function VenueDecisions({
  venueId,
  decisions,
}: {
  venueId: string;
  decisions: VenueDecision[];
}) {
  const t = useTranslations('decisions');
  const [open, setOpen] = useState<VenueDecision | null>(null);
  const [answers, setAnswers] = useState(0);
  // An answer from before the dialog opened is not shown in it.
  const [openedAt, setOpenedAt] = useState(0);
  const [state, formAction, pending] = useActionState<DecisionState, FormData>(
    async (_previous, data) => {
      const answer = await decideVenueAction(data);
      setAnswers((n) => n + 1);
      if (!answer.error || answer.error === 'already-decided') setOpen(null);
      return answer;
    },
    {},
  );
  const message = state.error && state.error !== 'reason' ? t(`errors.${state.error}`) : undefined;
  const hidden = (decision: VenueDecision) => (
    <>
      <input type="hidden" name="venueId" value={venueId} />
      <input type="hidden" name="decision" value={decision} />
    </>
  );

  return (
    <div className="mb-6 flex flex-col items-start gap-3">
      {message && !open && (
        <p role="alert" className="m-0 text-danger">
          {message}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {decisions.map((decision) =>
          decision === 'approve' || decision === 'restore' ? (
            <form key={decision} action={formAction}>
              {hidden(decision)}
              <Button type="submit" isPending={pending && !open}>
                {t(decision)}
              </Button>
            </form>
          ) : (
            <Dialog
              key={decision}
              title={t(`${decision}Title`)}
              isOpen={open === decision}
              onOpenChange={(isOpen) => {
                setOpen(isOpen ? decision : null);
                setOpenedAt(answers);
              }}
              trigger={<Button variant="danger">{t(decision)}</Button>}
            >
              {(close) => {
                const fresh = answers > openedAt && state.decision === decision;
                return (
                  <form action={formAction} className="flex flex-col gap-4" noValidate>
                    {hidden(decision)}
                    {fresh && message && (
                      <p role="alert" className="m-0 text-danger">
                        {message}
                      </p>
                    )}
                    <TextField
                      key={answers}
                      label={t('reason')}
                      name="reason"
                      description={t('reasonHint')}
                      defaultValue={fresh ? (state.reason ?? '') : ''}
                      isRequired
                      isInvalid={fresh && state.error === 'reason'}
                      errorMessage={t('reasonError')}
                    />
                    <div className="flex justify-end gap-2">
                      <Button variant="secondary" onPress={close}>
                        {t('cancel')}
                      </Button>
                      <Button type="submit" variant="danger" isPending={pending}>
                        {t(`${decision}Confirm`)}
                      </Button>
                    </div>
                  </form>
                );
              }}
            </Dialog>
          ),
        )}
      </div>
    </div>
  );
}
