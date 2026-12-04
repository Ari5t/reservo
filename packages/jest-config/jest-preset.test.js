'use strict';

const fs = require('node:fs');
const preset = require('./jest-preset.js');

test('transform points to an installed @swc/jest', () => {
  const [[pattern, [transformer]]] = Object.entries(preset.transform);
  expect(new RegExp(pattern).test('index.ts')).toBe(true);
  expect(fs.existsSync(transformer)).toBe(true);
});

test('maps NodeNext .js specifiers back to source files', () => {
  const [[from, to]] = Object.entries(preset.moduleNameMapper);
  expect('./index.js'.replace(new RegExp(from), to)).toBe('./index');
  expect(new RegExp(from).test('react')).toBe(false);
});

test('unit preset skips integration tests', () => {
  const ignored = (path) => preset.testPathIgnorePatterns.some((p) => new RegExp(p).test(path));
  expect(ignored('/repo/services/auth/src/auth.int.test.ts')).toBe(true);
  expect(ignored('/repo/services/auth/src/auth.test.ts')).toBe(false);
});

test('transform enables legacy decorators with metadata', () => {
  const [[, [, options]]] = Object.entries(preset.transform);
  expect(options.jsc.parser.decorators).toBe(true);
  expect(options.jsc.transform).toMatchObject({ legacyDecorator: true, decoratorMetadata: true });
});

test('integration preset runs only *.int.test files, serially, with a long timeout', () => {
  const integration = require('./integration/jest-preset.js');
  expect(integration.testMatch).toEqual(['<rootDir>/src/**/*.int.test.{ts,tsx}']);
  expect(integration.maxWorkers).toBe(1);
  expect(integration.testTimeout).toBeGreaterThanOrEqual(120_000);
  expect(integration.transform).toBe(preset.transform);
});
