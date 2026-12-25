import { describe, expect, it } from 'vitest';
import type { Slot } from '../src';
import { fillOpenSpace } from '../src';
import { mod, sems } from './fixtures';

const space = (init: Partial<Slot> & Pick<Slot, 'id'>): Slot => ({
  sem: 'Y2S2',
  units: 4,
  category: 'GE-CE',
  programme: 'Primary degree',
  label: 'Pick',
  detail: '',
  kind: 'elective',
  codes: [],
  ...init,
});

describe('fillOpenSpace for a replacement course', () => {
  const old = mod({ code: 'OLD1000', sem: 'Y1S1', category: 'CD' });

  it('fills a space of a requirement the old course did not fill, keeping the units left over', () => {
    const p = { slots: [space({ id: 'ge' })] };
    expect(fillOpenSpace(p, mod({ code: 'GEX1000', sem: 'Y1S1', category: 'GE-CE', units: 2 }), sems(), old)?.id).toBe('ge');
    expect(p.slots).toEqual([space({ id: 'ge', units: 2 })]);
  });

  it.each<[string, Partial<Slot>]>([
    ['by category', { category: 'CD' }],
    ['by list', { codes: ['OLD1000', 'NEW1000'] }],
  ])('leaves a space of the same requirement alone, matched %s', (_, init) => {
    const p = { slots: [space({ id: 's', ...init })] };
    expect(fillOpenSpace(p, mod({ code: 'NEW1000', sem: 'Y1S1', category: 'CD' }), sems(), old)).toBeNull();
    expect(p.slots).toHaveLength(1);
  });
});
