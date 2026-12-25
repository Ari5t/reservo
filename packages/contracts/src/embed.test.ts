import { readFileSync } from 'node:fs';
import { accentFits, embedOriginsDto, HARDEST_BACKGROUND, widgetThemes } from './embed.js';

const accepts = (...origins: string[]) => embedOriginsDto.safeParse({ origins }).success;

test.each([
  'https://club.example',
  'https://www.club.example',
  'https://club.example:8443',
  'https://xn--80ak6aa92e.com',
  'http://localhost',
  'http://localhost:8080',
])('accepts %s', (origin) => expect(accepts(origin)).toBe(true));

test.each([
  'https://club.example/page',
  'https://club.example/',
  'https://*.club.example',
  'https://*',
  'http://club.example',
  'http://127.0.0.1:8080',
  'https://club.example;script-src',
  'https://club.example https://other.example',
  "https://club.example'",
  'https://CLUB.example',
  'HTTPS://club.example',
  'https://club.example:443',
  'https://club.example:65536',
  'https://user@club.example',
  'https://клуб.укр',
  'https://club..example',
  'https://-club.example',
  'ftp://club.example',
  'club.example',
  '',
])('refuses %s', (origin) => expect(accepts(origin)).toBe(false));

test('at most 20 distinct origins, and none is fine', () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => `https://s${i}.example`);
  expect(accepts()).toBe(true);
  expect(accepts(...many(20))).toBe(true);
  expect(accepts(...many(21))).toBe(false);
  expect(accepts('https://a.example', 'https://a.example')).toBe(false);
});

test('an accent needs 4.5 to 1 against the hardest background', () => {
  // On #eeece3 (light): #69696a gives 4.6, #6c6c6d gives 4.4.
  expect(accentFits('light', '#666666')).toBe(true);
  expect(accentFits('light', '#6e6e6e')).toBe(false);
  // On #222e28 (dark).
  expect(accentFits('dark', '#969696')).toBe(true);
  expect(accentFits('dark', '#8c8c8c')).toBe(false);
  expect(accentFits('light', '#fff59d')).toBe(false);
  expect(accentFits('light', 'red;}body{display:none')).toBe(false);
  expect(accentFits('light', '#000')).toBe(false);
});

test("the hardest backgrounds are Solune's own", () => {
  const css = readFileSync(new URL('../../ui/src/tokens/tokens.css', import.meta.url), 'utf8');
  const blocks = {
    light: /:root \{[^}]*\}/g,
    dark: /:root\[data-theme='dark'\] \{[^}]*\}/g,
  };
  const luma = (hex: string) =>
    [1, 3, 5].reduce(
      (sum, i, k) => sum + parseInt(hex.slice(i, i + 2), 16) * [0.21, 0.72, 0.07][k]!,
      0,
    );
  for (const theme of widgetThemes) {
    const block = [...css.matchAll(blocks[theme])].map((m) => m[0]).join('');
    const backgrounds = [...block.matchAll(/--sol-color-(?:bg|surface|surface-sunken): (#\w+);/g)]
      .map((m) => m[1]!)
      .sort((a, b) => luma(a) - luma(b));
    expect(backgrounds).toHaveLength(3);
    expect(HARDEST_BACKGROUND[theme]).toBe(backgrounds[theme === 'light' ? 0 : 2]);
  }
});
