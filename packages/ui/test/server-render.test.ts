import { createElement as h, type ComponentType } from 'react';
import { renderToString } from 'react-dom/server';
import { expect, test } from 'vitest';

// The parts a server component renders, with the serializable props it can pass.
const cases: [string, Record<string, unknown>, string[]][] = [
  [
    'Table',
    {
      caption: 'Users',
      columns: [{ key: 'email', header: 'Email', isRowHeader: true }],
      rows: [{ key: '1', cells: { email: 'ann@example.com' } }],
      empty: 'No users found',
    },
    ['Users', 'Email', 'ann@example.com'],
  ],
  [
    'Pagination',
    { 'aria-label': 'Pages', next: { href: '/users?cursor=a', label: 'Next page' } },
    ['Next page', '/users?cursor=a'],
  ],
  ['Stat', { label: 'Confirmed', value: '12', hint: 'Last 30 days' }, ['Confirmed', '12', 'days']],
  ['EmptyState', { title: 'No courts yet' }, ['No courts yet']],
  [
    'NavTabs',
    { 'aria-label': 'Sections', items: [{ href: '/a', label: 'Overview', isCurrent: true }] },
    ['Overview', 'aria-current="page"'],
  ],
  ['Link', { href: '/venues', children: 'All venues' }, ['All venues', 'href="/venues"']],
  ['Alert', { tone: 'danger', title: 'Could not save' }, ['Could not save', 'role="alert"']],
];

test.each(cases)('%s renders on the server', async (name, props, expected) => {
  const kit = (await import('solune-ui')) as unknown as Record<
    string,
    ComponentType<Record<string, unknown>>
  >;
  const html = renderToString(h(kit[name]!, props));
  for (const text of expected) expect(html).toContain(text);
});
