import { emptyPlan } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { creditUnits, internshipSlotsMissing, syncInternshipSlots } from './internships';

const atap = { id: 'i', sem: 'Y3S2', name: 'ATAP', code: 'CP3880', period: '', credit: '12 units', notes: '' };
const base = () => emptyPlan({ id: 'p', name: 'P', matricYear: 2024, currentSem: 'Y3S1' });

describe('internship credit spaces', () => {
  it('reads units from the credit text', () => {
    expect(creditUnits('12 units')).toBe(12);
    expect(creditUnits('6u')).toBe(6);
    expect(creditUnits('')).toBe(0);
  });

  it('adds a space for an internship with units and keeps it in step', () => {
    const p = { ...base(), internships: [atap] };
    expect(internshipSlotsMissing(p)).toBe(true);
    syncInternshipSlots(p);
    expect(p.slots).toMatchObject([{ kind: 'internship', sem: 'Y3S2', units: 12, label: 'ATAP' }]);
    expect(internshipSlotsMissing(p)).toBe(false);
    p.internships[0] = { ...atap, sem: 'Y4S1' };
    syncInternshipSlots(p);
    expect(p.slots).toMatchObject([{ sem: 'Y4S1' }]);
  });

  it('drops the space when the internship goes, and adds none without units', () => {
    const p = { ...base(), internships: [atap] };
    syncInternshipSlots(p);
    p.internships = [{ ...atap, credit: '' }];
    syncInternshipSlots(p);
    expect(p.slots).toEqual([]);
  });
});
