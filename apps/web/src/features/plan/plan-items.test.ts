import { newModule } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { linkTarget, resultLabel } from './plan-items';

describe('resultLabel with GPA hidden', () => {
  const graded = newModule({ id: '1', code: 'CS1101S', sem: 'Y1S1', grade: 'B+', final: true });
  const targeted = newModule({ id: '2', code: 'CS2030S', sem: 'Y2S1', predicted: 'A-' });
  const su = newModule({ id: '3', code: 'GEA1000', sem: 'Y1S1', grade: 'S', final: true, su: true });

  it('shows grades and targets by default', () => {
    expect(resultLabel(graded)).toBe('B+');
    expect(resultLabel(targeted)).toBe('A- target');
  });

  it('shows Done instead of letter grades, drops targets, and keeps S/U', () => {
    expect(resultLabel(graded, true)).toBe('Done');
    expect(resultLabel(targeted, true)).toBeNull();
    expect(resultLabel(su, true)).toBe('S');
  });
});

describe('linkTarget', () => {
  it('splits a deep link into its page, search and card', () => {
    expect(linkTarget('/#su')).toEqual({ to: '/', search: {}, hash: 'su' });
    expect(linkTarget('/requirements#core')).toEqual({ to: '/requirements', search: {}, hash: 'core' });
    expect(linkTarget('/plan?show=a&open=a')).toEqual({ to: '/plan', search: { open: 'a', show: 'a' } });
    expect(linkTarget('/exchange?tab=internships')).toEqual({ to: '/exchange', search: { tab: 'internships' } });
  });
});
