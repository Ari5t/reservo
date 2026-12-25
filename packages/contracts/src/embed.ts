import { z } from 'zod';

export const MAX_EMBED_ORIGINS = 20;

const LABEL = '[a-z0-9]([a-z0-9-]*[a-z0-9])?';
const ORIGIN = new RegExp(`^(https://${LABEL}(\\.${LABEL})*|http://localhost)(:[0-9]{1,5})?$`);

/** A browser never writes the default port or a leading zero, so such an origin would never match. */
const isPort = (value: string) => {
  const port = /:([0-9]+)$/.exec(value)?.[1];
  if (port === undefined) return true;
  const byDefault = value.startsWith('https:') ? '443' : '80';
  return !port.startsWith('0') && Number(port) <= 65_535 && port !== byDefault;
};

/**
 * A website that may embed a venue. The value ends up in a `frame-ancestors` header, and
 * the URL parser accepts `https://a.com;script-src` and `https://*`, hence the pattern.
 */
export const embedOrigin = z
  .string()
  .max(261)
  .refine((v) => ORIGIN.test(v) && isPort(v), 'expected https://host or http://localhost');

const origins = z
  .array(embedOrigin)
  .max(MAX_EMBED_ORIGINS)
  .refine((list) => new Set(list).size === list.length, 'origins must be unique');

export const embedOriginsDto = z.strictObject({ origins });
export const embedOriginsJson = z.strictObject({ origins: z.array(z.string()) });
export type EmbedOriginsDto = z.infer<typeof embedOriginsDto>;
export type EmbedOriginsJson = z.infer<typeof embedOriginsJson>;

export const widgetBlocks = ['booking', 'availability', 'button'] as const;
export const widgetThemes = ['light', 'dark'] as const;
export const widgetRadii = ['square', 'soft', 'round'] as const;
export type WidgetBlock = (typeof widgetBlocks)[number];
export type WidgetTheme = (typeof widgetThemes)[number];
export type WidgetRadius = (typeof widgetRadii)[number];

/**
 * The darkest light background and the lightest dark one of Solune's tokens (a test compares them).
 * An accent readable on these is readable on the others, and keeps the theme's own text color
 * readable on the accent.
 */
export const HARDEST_BACKGROUND: Record<WidgetTheme, string> = {
  light: '#eeece3',
  dark: '#222e28',
};

/** WCAG relative luminance of `#rrggbb`. */
const luminance = (color: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(color.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Whether `#rrggbb` reads on the theme's backgrounds: contrast of at least 4.5 to 1. */
export function accentFits(theme: WidgetTheme, color: string): boolean {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return false;
  const [low, high] = [luminance(color), luminance(HARDEST_BACKGROUND[theme])].sort(
    (a, b) => a - b,
  ) as [number, number];
  return (high + 0.05) / (low + 0.05) >= 4.5;
}
