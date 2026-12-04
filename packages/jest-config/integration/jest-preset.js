'use strict';

const base = require('../jest-preset.js');

/** Integration tests: *.int.test.ts, may start containers, run one file at a time. */
/** @type {import('jest').Config} */
module.exports = {
  ...base,
  testMatch: ['<rootDir>/src/**/*.int.test.{ts,tsx}'],
  testPathIgnorePatterns: ['/node_modules/'],
  testTimeout: 120_000,
  maxWorkers: 1,
};
