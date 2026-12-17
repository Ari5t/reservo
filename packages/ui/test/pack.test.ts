import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';

let dir: string;
let files: string[];
let manifest: Record<string, unknown>;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'solune-pack-'));
  const out = execFileSync('pnpm', ['pack', '--pack-destination', dir], { encoding: 'utf8' });
  const tarball = out.trim().split('\n').pop()!.trim();
  files = execFileSync('tar', ['-tzf', tarball], { encoding: 'utf8' })
    .split('\n')
    .filter(Boolean)
    .map((f) => f.replace(/^package\//, ''));
  manifest = JSON.parse(
    execFileSync('tar', ['-xzOf', tarball, 'package/package.json'], { encoding: 'utf8' }),
  );
}, 60_000);

afterAll(() => rmSync(dir, { recursive: true, force: true }));

test('tarball holds the built files, README and license, and nothing from src', () => {
  for (const f of [
    'dist/index.js',
    'dist/index.d.ts',
    'dist/styles.css',
    'dist/fonts/barlow-latin-400-normal.woff2',
    'dist/fonts/barlow-latin-500-normal.woff2',
    'dist/fonts/barlow-condensed-latin-500-normal.woff2',
    'dist/fonts/barlow-condensed-latin-600-normal.woff2',
    'README.md',
    'LICENSE',
    'package.json',
  ]) {
    expect(files).toContain(f);
  }
  expect(files.filter((f) => /^(src|test|\.storybook)\//.test(f) || /\.stories\./.test(f))).toEqual(
    [],
  );
});

test('packed manifest declares license and access, with plain semver ranges only', () => {
  expect(manifest['license']).toBe('MIT');
  expect(manifest['publishConfig']).toMatchObject({ access: 'public', provenance: true });
  expect(manifest['repository']).toBeTruthy();
  const ranges = ['dependencies', 'peerDependencies', 'optionalDependencies'].flatMap((k) =>
    Object.values((manifest[k] ?? {}) as Record<string, string>),
  );
  expect(ranges.length).toBeGreaterThan(0);
  for (const r of ranges) expect(r).not.toMatch(/^(workspace|catalog):/);
});
