'use strict';

/** Shared Jest preset: TypeScript through SWC, no type check (typecheck is its own task). */
/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/src/**/*.test.{ts,tsx}'],
  // Integration tests need Docker; they run only through the integration preset.
  testPathIgnorePatterns: ['/node_modules/', '\\.int\\.test\\.tsx?$'],
  transform: {
    // Resolved here so consumers don't need @swc/jest themselves.
    '^.+\\.(t|j)sx?$': [
      require.resolve('@swc/jest'),
      {
        jsc: {
          parser: { syntax: 'typescript', tsx: true, decorators: true },
          // Legacy decorators + metadata for NestJS dependency injection; inert without decorators.
          transform: {
            react: { runtime: 'automatic' },
            legacyDecorator: true,
            decoratorMetadata: true,
          },
        },
      },
    ],
  },
  // NodeNext sources import './x.js'; map it back to the .ts file.
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
};
