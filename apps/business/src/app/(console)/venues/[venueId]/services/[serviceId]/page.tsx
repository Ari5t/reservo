import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { ConfirmAction } from '../../../../../../components/confirm-action';
import { NoCourts } from '../../../../../../components/no-courts';
import { SectionHeader } from '../../../../../../components/page-header';
import { AddPrice } from '../../../../../../components/price-form';
import { RemoveButton } from '../../../../../../components/remove-button';
import { ServiceForm } from '../../../../../../components/service-form';
import { Card, EmptyState, Table } from '../../../../../../components/solune';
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
  const rows = service.pricingRules.map((rule) => {
    const window = {
      days: rule.weekdays.map((day) => weekdayName(day)).join(', '),
      start: rule.start,
      end: rule.end,
    };
    return {
      key: rule.id,
      cells: {
        days: window.days,
        hours: (
          <span className="whitespace-nowrap">
            {rule.start}–{rule.end}
          </span>
        ),
        price: formatMoney(rule.price, venue.currency),
        actions: !readOnly && (
          <RemoveButton
            action={removePriceAction.bind(null, venue.id, service.id, rule.id)}
            label={prices('removeLabel', window)}
            focusId="prices"
          />
        ),
      },
    };
  });

  return (
    <>
      <section className="mb-8">
        <SectionHeader title={service.name} />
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
          <div className="max-w-2xl">
            <Card>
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
            </Card>
          </div>
        )}
      </section>

      <section className="mb-8">
        <SectionHeader
          id="prices"
          title={prices('title')}
          action={
            !readOnly && (
              <AddPrice venueId={venue.id} serviceId={service.id} currency={venue.currency} />
            )
          }
        />
        <Table
          caption={prices('title')}
          isCaptionHidden
          columns={[
            { key: 'days', header: prices('days'), isRowHeader: true },
            { key: 'hours', header: prices('hours') },
            { key: 'price', header: prices('priceColumn'), align: 'end' },
            { key: 'actions', header: prices('actions'), isHeaderHidden: true, align: 'end' },
          ]}
          rows={rows}
          empty={<EmptyState title={prices('empty')} />}
        />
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
