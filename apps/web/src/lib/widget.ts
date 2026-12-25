import { accentFits, type WidgetTheme } from '@reservo/contracts';

/** The query every widget page and every link inside a block keeps. */
const KEPT = ['theme', 'accent', 'radius', 'origin'] as const;

export type WidgetQuery = Partial<Record<(typeof KEPT)[number], string | string[] | undefined>>;

export const widgetParams = (query: WidgetQuery) =>
  Object.fromEntries(
    KEPT.map((key) => [key, typeof query[key] === 'string' ? query[key] : undefined]),
  ) as Partial<Record<(typeof KEPT)[number], string>>;

export const widgetTheme = (raw: unknown): WidgetTheme => (raw === 'dark' ? 'dark' : 'light');

/** `soft` is Solune's own. */
const RADII: Record<string, Record<string, string>> = {
  square: { sm: '0', md: '0', lg: '0', full: '0' },
  round: { sm: '0.5rem', md: '1.25rem', lg: '1.5rem' },
};

/** Solune variables for a widget. Built from validated values only: it goes into a `<style>`. */
export function widgetStyle(theme: WidgetTheme, accent: unknown, radius: unknown): string {
  const rules: string[] = [];
  if (typeof accent === 'string' && accentFits(theme, accent)) {
    const away = theme === 'light' ? 'black' : 'white';
    rules.push(
      `--sol-color-accent:${accent}`,
      `--sol-color-accent-hover:color-mix(in srgb,${accent} 85%,${away})`,
    );
  }
  if (typeof radius === 'string' && Object.hasOwn(RADII, radius)) {
    for (const [size, value] of Object.entries(RADII[radius]!)) {
      rules.push(`--sol-radius-${size}:${value}`);
    }
  }
  // More specific than the kit's `:root[data-theme='dark']`.
  return rules.length ? `html:root[data-theme]{${rules.join(';')}}` : '';
}

/** Nothing that could end the header or name more than one origin. Catalog is the real check. */
const HEADER_SAFE = /^https?:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*(:[0-9]{1,5})?$/;

/**
 * Who may frame a widget: the venue's websites and the business app (for its preview). `origins` is
 * undefined when the list could not be read, and then nobody may.
 */
export function frameAncestors(origins: string[] | undefined, businessUrl: string): string {
  const allowed = origins
    ? [...origins.filter((o) => HEADER_SAFE.test(o)), new URL(businessUrl).origin]
    : ["'none'"];
  return `frame-ancestors ${allowed.join(' ')}`;
}
