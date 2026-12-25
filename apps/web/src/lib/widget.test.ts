import { frameAncestors, widgetParams, widgetStyle, widgetTheme } from './widget';

const business = 'http://business.example:3300/';

describe('frameAncestors', () => {
  it('allows the listed websites and the business app, nothing else', () => {
    expect(frameAncestors(['https://club.example'], business)).toBe(
      'frame-ancestors https://club.example http://business.example:3300',
    );
    expect(frameAncestors([], business)).toBe('frame-ancestors http://business.example:3300');
  });

  it('allows nobody when the list could not be read', () => {
    expect(frameAncestors(undefined, business)).toBe("frame-ancestors 'none'");
  });

  it('drops a value that could say more than one origin', () => {
    const bad = [
      'https://a.example;script-src',
      'https://*',
      'https://a.example https://b.example',
    ];
    expect(frameAncestors(bad, business)).toBe('frame-ancestors http://business.example:3300');
  });
});

describe('widget appearance', () => {
  it('is light unless dark is asked for', () => {
    expect(widgetTheme('dark')).toBe('dark');
    for (const raw of ['neon', undefined, ['dark']]) expect(widgetTheme(raw)).toBe('light');
  });

  it('sets a readable accent and the corners', () => {
    const css = widgetStyle('dark', '#ffb000', 'round');
    expect(css).toContain('--sol-color-accent:#ffb000');
    expect(css).toContain('--sol-radius-md:1.25rem');
    expect(widgetStyle('light', undefined, 'square')).toContain('--sol-radius-full:0');
  });

  it('lets nothing unchecked into the styles', () => {
    expect(widgetStyle('light', 'red;}body{display:none', 'neon')).toBe('');
    expect(widgetStyle('light', '#ffb000', 'constructor')).toBe('');
    expect(widgetStyle('light', ['#000000'], ['round'])).toBe('');
  });

  it('keeps only its own parameters, once each', () => {
    const query = { theme: 'dark', origin: 'https://a.example', radius: ['a', 'b'], x: '1' };
    expect(widgetParams(query)).toEqual({ theme: 'dark', origin: 'https://a.example' });
  });
});
