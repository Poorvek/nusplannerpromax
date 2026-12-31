import { emptyPlan } from '@plannerpromax/domain';
import { buildSemesters } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { categoryFilter } from '../plan/course-filter';
import { backupPool, registeringSem, selectBackups } from './backups';

const list = [
  { moduleCode: 'GEA1000', title: '', semesters: [1, 2] },
  { moduleCode: 'GEC1001', title: '', semesters: [1] },
  { moduleCode: 'GEC1002', title: '', semesters: [2] },
  { moduleCode: 'GEC2001', title: '', semesters: [2] },
  { moduleCode: 'GEC1003', title: '', semesters: [2] },
  { moduleCode: 'CS1010', title: '', semesters: [1, 2] },
  { moduleCode: 'CS1010S', title: '', semesters: [2] },
];
const base = { alternatives: [], groupCodes: [], filter: null, list, semType: 2, inPlan: new Set<string>() };
const gec = categoryFilter('GE-CC', 'Cultures & Connections', null);

describe('backupPool', () => {
  it('uses the choice group first, offered that semester and not in the plan', () => {
    expect(backupPool({ ...base, code: 'CS1010', groupCodes: ['CS1010', 'CS1010S', 'CS1101S'] })).toEqual(['CS1010S']);
    expect(backupPool({ ...base, code: 'CS1010', groupCodes: ['CS1010', 'CS1010S'], inPlan: new Set(['CS1010S']) })).toEqual([]);
  });

  it('prefers the same level within a GE pillar and skips courses not offered that semester', () => {
    expect(backupPool({ ...base, code: 'GEC1001', filter: gec })).toEqual(['GEC1002', 'GEC1003', 'GEC2001']);
    expect(backupPool({ ...base, code: 'GEC1001', filter: gec, semType: 1 })).toEqual([]);
  });

  it('suggests nothing when any course would do', () => {
    expect(backupPool({ ...base, code: 'XX1000', filter: categoryFilter('UE', 'Unrestricted', null) })).toEqual([]);
    expect(backupPool({ ...base, code: 'GEC1001', filter: gec, list: null })).toEqual([]);
  });
});

describe('selectBackups', () => {
  it('takes the first passing courses and stops asking once it has enough', async () => {
    const asked: string[] = [];
    const ok = async (c: string) => {
      asked.push(c);
      if (c === 'C') throw new Error('offline');
      return c !== 'A';
    };
    expect(await selectBackups(['A', 'B', 'C', 'D', 'E'], ok)).toEqual(['B', 'D']);
    expect(asked).toEqual(['A', 'B', 'C', 'D']);
  });
});

describe('registeringSem', () => {
  const semesters = buildSemesters(2025);
  const plan = emptyPlan({ id: 'p', name: 'p', matricYear: 2025, currentSem: 'Y2S2' });
  const at = (time: string, p = plan) => registeringSem(p, semesters, new Date(`${time}+08:00`))?.id ?? null;
  it('is the semester being registered for, from the first round to the last', () => {
    expect(at('2026-12-28T08:59')).toBeNull();
    expect(at('2026-12-28T09:00')).toBe('Y2S2');
    // Between rounds, and whichever semester the plan is on.
    expect(at('2027-01-01T03:00')).toBe('Y2S2');
    expect(at('2027-01-01T03:00', { ...plan, currentSem: 'Y2S1' })).toBe('Y2S2');
    expect(at('2027-01-21T18:00')).toBe('Y2S2');
    expect(at('2027-01-21T18:01')).toBeNull();
  });
  it('is null for exchange or an internship, and once the degree is over', () => {
    expect(at('2027-01-01T03:00', { ...plan, exchangeSems: ['Y2S2'] })).toBeNull();
    expect(registeringSem(plan, buildSemesters(2021), new Date('2027-01-01T03:00+08:00'))).toBeNull();
  });
});
