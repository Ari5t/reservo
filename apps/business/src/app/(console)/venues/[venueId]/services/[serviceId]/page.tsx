import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { ConfirmAction } from '../../../../../../components/confirm-action';
import { NoCourts } from '../../../../../../components/no-courts';
import { PriceForm } from '../../../../../../components/price-form';
import { RemoveButton } from '../../../../../../components/remove-button';
import { ServiceForm } from '../../../../../../components/service-form';
import { weekdayName } from '../../../../../../lib/format';
import { formatMoney, moneyText } from '../../../../../../lib/money';
import { venueOf } from '../../../../../../server/data';
import { archiveServiceAction, removePriceAction } from '../../../../../../server/service-actions';

export default async function ServicePage({
  params,
}: {
  params: Promise<{ venueId: string; serviceId: string }>;
}) {
  const { venueId, serviceId } = await params;
  const venue = await venueOf(venueId, `/venues/${venueId}/services/${serviceId}`);
  const service = venue.services.find((s) => s.id === serviceId) ?? notFound();
  const t = await getTranslations('services');
  const prices = await getTranslations('prices');
  const courts = venue.resources.filter((r) => !r.archivedAt).map(({ id, name }) => ({ id, name }));
  const readOnly = Boolean(venue.archivedAt ?? service.archivedAt);
  const heading = 'mb-3 mt-0 text-[1.0625rem] font-medium';

  return (
    <>
      <section className="mb-6">
        <h2 className={heading}>{service.name}</h2>
        {readOnly ? (
          <>
            {service.archivedAt && <p>{t('archived')}</p>}
            <p>
              {t('summary', {
                minutes: service.durationMinutes,
                players: service.capacity,
                price: formatMoney(service.basePrice, venue.currency),
              })}
            </p>
          </>
        ) : courts.length === 0 ? (
          <NoCourts venueId={venue.id} />
        ) : (
          <ServiceForm
            venueId={venue.id}
            currency={venue.currency}
            courts={courts}
            service={{
              id: service.id,
              name: service.name,
              durationMinutes: service.durationMinutes,
              stepMinutes: service.stepMinutes,
              capacity: service.capacity,
              price: moneyText(service.basePrice),
              // An archived court drops out on the next save.
              resourceIds: service.resourceIds.filter((id) => courts.some((c) => c.id === id)),
            }}
          />
        )}
      </section>

      <section className="mb-6">
        <h2 id="prices" tabIndex={-1} className={heading}>
          {prices('title')}
        </h2>
        {service.pricingRules.length === 0 ? (
          <p>{prices('empty')}</p>
        ) : (
          <ul className="m-0 mb-4 flex list-none flex-col gap-3 p-0">
            {service.pricingRules.map((rule) => {
              const window = {
                days: rule.weekdays.map((day) => weekdayName(day)).join(', '),
                start: rule.start,
                end: rule.end,
              };
              return (
                <li key={rule.id} className="flex flex-wrap items-center gap-3">
                  <span>
                    {prices('rule', { ...window, price: formatMoney(rule.price, venue.currency) })}
                  </span>
                  {!readOnly && (
                    <RemoveButton
                      action={removePriceAction.bind(null, venue.id, service.id, rule.id)}
                      label={prices('removeLabel', window)}
                      focusId="prices"
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {!readOnly && (
          <>
            <h3 className="mb-3 mt-4 text-base font-medium">{prices('newTitle')}</h3>
            <PriceForm venueId={venue.id} serviceId={service.id} currency={venue.currency} />
          </>
        )}
      </section>

      {!readOnly && (
        <ConfirmAction
          action={archiveServiceAction.bind(null, venue.id, service.id)}
          label={t('archive')}
          title={t('archiveTitle', { name: service.name })}
          body={t('archiveBody')}
          confirm={t('archiveConfirm')}
        />
      )}
    </>
  );
}
