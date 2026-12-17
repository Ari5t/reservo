import { renderToStaticMarkup } from 'react-dom/server';
import { CourtCover } from './court-cover';

describe('CourtCover', () => {
  it.each([
    ['padel', 'bg-accent'],
    ['tennis', 'bg-clay'],
    ['squash', 'bg-accent'],
  ])('draws %s hidden from assistive technology', (category, surface) => {
    const html = renderToStaticMarkup(<CourtCover category={category} />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain(surface);
    expect(html).not.toContain('role=');
    expect(html).not.toContain('<title');
  });

  it('draws a different court per category', () => {
    expect(renderToStaticMarkup(<CourtCover category="tennis" />)).toContain('data-court="tennis"');
    expect(renderToStaticMarkup(<CourtCover category="padel" />)).toContain('data-court="padel"');
  });
});
