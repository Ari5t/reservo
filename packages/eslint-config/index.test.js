import { Linter } from 'eslint';
import { ui } from './index.js';

const linter = new Linter({ cwd: '/repo/packages/ui' });

const boundaryErrors = (code) =>
  linter
    .verify(code, ui, { filename: '/repo/packages/ui/src/component.ts' })
    .filter((m) => m.ruleId === 'no-restricted-imports');

test('blocks Reservo workspace imports in solune-ui', () => {
  const [error] = boundaryErrors("import { x } from '@reservo/web';\nexport { x };");
  expect(error?.message).toContain('@reservo/web');
});

test('blocks relative imports into apps/ and services/', () => {
  expect(boundaryErrors("export * from '../../../apps/web/src/page';")).toHaveLength(1);
  expect(boundaryErrors("export * from '../../../services/booking/src/index';")).toHaveLength(1);
});

test('allows third-party and local imports', () => {
  expect(
    boundaryErrors("export * from 'react-aria-components';\nexport * from './button';"),
  ).toEqual([]);
});

test('does not apply outside src', () => {
  const messages = linter.verify("import '@reservo/web';", ui, {
    filename: '/repo/packages/ui/.storybook/main.ts',
  });
  expect(messages.filter((m) => m.ruleId === 'no-restricted-imports')).toEqual([]);
});
