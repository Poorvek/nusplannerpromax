import { emptyPlan, newModule, type PlanModule } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { exchangeCheck, sepTable } from './exchange-check';

const ex = (o: Pick<PlanModule, 'id' | 'code'> & Partial<PlanModule>) => newModule({ sem: 'Y3S1', exchange: true, grading: 'EXCH', mappingStatus: 'draft', ...o });
const plan = (modules: PlanModule[]) => emptyPlan({ id: 'p', name: 'p', matricYear: 2024, exchangeSems: ['Y3S1'], modules });
const opts = { label: (s: string) => (s === 'Y2S1' ? 'Y2 Sem 1' : s), countsAs: (c: string) => (c === 'CORE' ? 'Major' : c) };

describe('exchange check', () => {
  it('sums units by status and warns when under the usual load', () => {
    const c = exchangeCheck(
      plan([
        ex({ id: 'a', code: 'IS3251', units: 4, mappingStatus: 'approved', category: 'CORE', programmes: ['Minor: Management'] }),
        ex({ id: 'b', code: 'IS3240', units: 4, mappingStatus: 'submitted' }),
        ex({ id: 'c', code: 'UNLISTED-1', units: 2, mappedAs: 'Unlisted course' }),
        ex({ id: 'd', code: 'MNO2705', units: 4, mappingStatus: 'rejected', category: 'CORE' }),
      ]),
      'Y3S1',
      { ...opts, programmes: ['Minor: Management'] },
    );
    expect(c.units).toEqual({ approved: 4, submitted: 4, draft: 2, rejected: 4 });
    expect(c.counts).toEqual({ approved: 1, submitted: 1, draft: 1, rejected: 1 });
    expect(c.mapped).toBe(10);
    expect(c.warnings).toEqual(['10u short of the usual 20u.', 'MNO2705 was rejected.']);
    // Rejected mappings count towards nothing; programmes count alongside the category.
    expect(c.towards).toEqual([
      { label: 'UE', units: 6 },
      { label: 'Major', units: 4 },
      { label: 'Minor: Management', units: 4 },
    ]);
  });

  it('warns about too many units, and a course planned elsewhere', () => {
    const c = exchangeCheck(
      plan([
        ex({ id: 'a', code: 'CS3230', units: 8, hostCourse: 'Algorithms' }),
        ex({ id: 'b', code: 'CS3231', units: 8, hostCourse: ' algorithms ' }),
        ex({ id: 'c', code: 'UNLISTED-1', units: 6, mappedAs: 'CS2040' }),
        ex({ id: 'd', code: 'CS2030', units: 4 }),
        newModule({ id: 'e', code: 'CS2040', sem: 'Y2S1' }),
        newModule({ id: 'f', code: 'CS2030S', sem: 'Y2S1' }),
      ]),
      'Y3S1',
      { ...opts, facts: (code) => (code === 'CS2030' ? { preclusions: ['CS2030S'] } : undefined) },
    );
    expect(c.warnings).toEqual(['26u is more than the 24u most faculties transfer.', 'CS2040 is also in Y2 Sem 1.', 'CS2030 overlaps CS2030S in Y2 Sem 1.']);
  });

  it('warns about a host course listed twice for one NUS course, but not one shared by two', () => {
    const c = exchangeCheck(
      plan([
        ex({ id: 'a', code: 'CS3230', units: 10, hostCourse: 'Algorithms', hostExtras: [{ name: ' algorithms ', credits: 3 }] }),
        ex({ id: 'b', code: 'CS3231', units: 10, hostCourse: 'Algorithms' }),
      ]),
      'Y3S1',
      opts,
    );
    expect(c.warnings).toEqual(['algorithms is mapped twice.']);
  });

  it('has no warnings for a full, clean semester', () => {
    const c = exchangeCheck(plan(Array.from({ length: 5 }, (_, i) => ex({ id: `m${i}`, code: `CS320${i}`, units: 4, hostCourse: `Host ${i}` }))), 'Y3S1', opts);
    expect(c.warnings).toEqual([]);
  });
});

describe('SEP form table', () => {
  it('copies one tab-separated row per mapping under a header', () => {
    const text = sepTable(
      [
        ex({ id: 'a', code: 'IS3251', units: 4, hostCourse: 'Economics of New Tech', hostCredits: 6, mappingStatus: 'approved' }),
        ex({ id: 'b', code: 'UNLISTED-1', units: 2, mappedAs: 'CS4xxx', hostCourse: 'Dutch', hostCredits: null, mappingStatus: '' }),
      ],
      'ECTS',
    );
    expect(text.split('\n')).toEqual([
      'NUS course\tNUS units\tCounts as\tHost course\tHost credits\tStatus',
      'IS3251\t4\tUE\tEconomics of New Tech\t6 ECTS\tapproved',
      'CS4xxx\t2\tUE\tDutch\t\tdraft',
    ]);
  });
});

describe('several host courses in the SEP form table', () => {
  it('lists every name and the credits added up', () => {
    const rows = [ex({ id: 'a', code: 'CS3230', hostCourse: 'Sorting', hostCredits: 3, hostExtras: [{ name: 'Graphs', credits: 4.5 }] })];
    expect(sepTable(rows, 'ECTS').split('\n')[1]).toBe('CS3230\t4\tUE\tSorting + Graphs\t7.5 ECTS\tdraft');
  });
});
