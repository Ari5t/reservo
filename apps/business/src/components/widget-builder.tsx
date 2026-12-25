'use client';

import {
  accentFits,
  widgetBlocks,
  widgetRadii,
  widgetThemes,
  type WidgetBlock,
  type WidgetRadius,
  type WidgetTheme,
} from '@reservo/contracts';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button, Select, TextField } from './solune';

/** The choice, its preview and the snippet for exactly that choice. */
export function WidgetBuilder({ venueId, webOrigin }: { venueId: string; webOrigin: string }) {
  const t = useTranslations('widget');
  const [block, setBlock] = useState<WidgetBlock>('booking');
  const [theme, setTheme] = useState<WidgetTheme>('light');
  const [radius, setRadius] = useState<WidgetRadius>('soft');
  const [typed, setTyped] = useState('');
  const [readable, setReadable] = useState('');
  const [copy, setCopy] = useState<{ snippet: string; ok: boolean }>();
  // The preview is framed by this app, which only the browser knows the address of.
  const [appOrigin, setAppOrigin] = useState('');
  useEffect(() => setAppOrigin(window.location.origin), []);

  // An unreadable color leaves the last readable one in place.
  const accent = [typed, readable].find((color) => accentFits(theme, color));
  const error =
    !typed || accentFits(theme, typed)
      ? undefined
      : !/^#[0-9a-f]{6}$/i.test(typed)
        ? t('accentFormat')
        : t(theme === 'light' ? 'tooLight' : 'tooDark');

  const choice = { theme, radius, ...(accent && { accent }) };
  const data = Object.entries({ venue: venueId, block, ...choice })
    .map(([name, value]) => ` data-${name}="${value}"`)
    .join('');
  const snippet = `<script src="${webOrigin}/embed.js"${data}></script>`;
  const preview = `${webOrigin}/embed/${venueId}/${block}?${new URLSearchParams({
    ...choice,
    origin: appOrigin,
  })}`;

  const options = <K extends string>(keys: readonly K[], label: (key: K) => string) =>
    keys.map((key) => ({ key, label: label(key) }));

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[19rem_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-4">
        <Select
          label={t('block')}
          selectedKey={block}
          onSelectionChange={(key) => setBlock(key as WidgetBlock)}
          options={options(widgetBlocks, (key) => t(`blocks.${key}`))}
        />
        <Select
          label={t('theme')}
          selectedKey={theme}
          onSelectionChange={(key) => setTheme(key as WidgetTheme)}
          options={options(widgetThemes, (key) => t(`themes.${key}`))}
        />
        <Select
          label={t('corners')}
          selectedKey={radius}
          onSelectionChange={(key) => setRadius(key as WidgetRadius)}
          options={options(widgetRadii, (key) => t(`radii.${key}`))}
        />
        <TextField
          label={t('accent')}
          description={t('accentHelp')}
          value={typed}
          onChange={(value) => {
            setTyped(value);
            if (!value || accentFits(theme, value)) setReadable(value);
          }}
          isInvalid={Boolean(error)}
          {...(error && { errorMessage: error })}
        />

        <div className="flex flex-col items-start gap-2">
          <h3 className="m-0 text-sm font-medium">{t('snippet')}</h3>
          <p className="m-0 text-sm text-muted">{t('snippetHelp')}</p>
          <code className="block w-full whitespace-pre-wrap break-all rounded-md border border-border bg-surface-sunken p-3 text-sm">
            {snippet}
          </code>
          <Button
            variant="secondary"
            onPress={() =>
              navigator.clipboard.writeText(snippet).then(
                () => setCopy({ snippet, ok: true }),
                () => setCopy({ snippet, ok: false }),
              )
            }
          >
            {t('copy')}
          </Button>
          <p role="status" className="m-0 text-sm">
            {copy?.snippet === snippet ? t(copy.ok ? 'copied' : 'copyFailed') : ''}
          </p>
        </div>
      </div>

      {appOrigin && (
        <iframe
          title={t('preview')}
          src={preview}
          className="h-[40rem] w-full rounded-md border border-border"
        />
      )}
    </div>
  );
}
