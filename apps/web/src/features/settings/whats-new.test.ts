import { expect, it } from 'vitest';
import pkg from '../../../package.json';
import { RELEASES } from './whats-new';

it('starts with the version being released', () => {
  expect(pkg.version.startsWith(`${RELEASES[0]!.version}.`)).toBe(true);
});

it('stays short: feature versions only, few entries, few lines', () => {
  const versions = RELEASES.map((r) => r.version);
  expect(new Set(versions).size).toBe(versions.length);
  for (const v of versions) expect(v).toMatch(/^\d+\.\d+$/);
  expect(versions.length).toBeLessThanOrEqual(5);
  for (const r of RELEASES) expect(r.changes.length).toBeLessThanOrEqual(4);
});
