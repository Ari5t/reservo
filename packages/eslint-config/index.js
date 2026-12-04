import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Shared rules for every Reservo workspace. */
export const base = [
  { ignores: ['**/dist/**', '**/coverage/**', '**/.next/**', '**/.turbo/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { languageOptions: { globals: { ...globals.node } } },
  {
    rules: {
      // `_`-prefixed names and rest siblings mark values left out on purpose.
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
    },
  },
  { files: ['**/*.test.{ts,tsx,js,mjs}'], languageOptions: { globals: { ...globals.jest } } },
  prettier,
];

/**
 * Solune UI must stay extractable: no imports from apps, services or Reservo workspaces.
 * See docs/architecture.md, "Boundary rules".
 */
export const uiBoundary = {
  files: ['src/**/*.{ts,tsx,js,jsx}'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: ['@reservo/*'],
            message: 'solune-ui must not depend on Reservo workspaces.',
          },
          {
            regex: '^(\\.\\./)+(apps|services)/',
            message: 'solune-ui must not import from apps/ or services/.',
          },
        ],
      },
    ],
  },
};

export const ui = [...base, { languageOptions: { globals: { ...globals.browser } } }, uiBoundary];
