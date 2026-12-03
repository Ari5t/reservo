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
