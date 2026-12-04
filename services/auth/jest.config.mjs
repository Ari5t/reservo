/** @type {import('jest').Config} */
export default {
  preset: '@reservo/jest-config',
  // NestJS 12 and jose are ESM-only, so this workspace runs Jest in native ESM mode.
  extensionsToTreatAsEsm: ['.ts'],
};
