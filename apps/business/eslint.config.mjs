import { base } from '@reservo/eslint-config';
import globals from 'globals';

export default [
  ...base,
  { languageOptions: { globals: { ...globals.browser } } },
  { ignores: ['next-env.d.ts', 'playwright-report/**', 'test-results/**'] },
];
