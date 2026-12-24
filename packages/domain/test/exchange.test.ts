import { describe, expect, it } from 'vitest';
import {
  buildSemesters,
  checkCourse,
  convertCredits,
  decodeSharedPlan,
  encodePlanForShare,
  recordTaken,
  semesterLoad,
  semesterUnits,
  takenOf,
  fillOpenSpace,
  newModule,
  placeCourse,
  semesterExchangeSummary,
  type Slot,
} from '../src';
import { mod, plan } from './fixtures';

const ects = { hostCredits: 30, nusUnits: 20 };
const ex = (code: string, units: number, hostCredits: number | null, mappingStatus: '' | 'approved' = '') =>
  mod({ code, sem: 'Y3S1', units, hostCredits, exchange: true, grading: 'EXCH', mappingStatus });

describe('convertCredits', () => {
  it('converts at the rate and rounds up to a whole unit, like the NUS SEP calculator', () => {
    expect(convertCredits(7.5, ects)).toEqual({ raw: 5, rounded: 5 });
    const five = convertCredits(5, ects)!;
    expect(five.raw).toBeCloseTo(3.333, 3);
    expect(five.rounded).toBe(4);
    expect(convertCredits(3, { hostCredits: 15, nusUnits: 20 })).toEqual({ raw: 4, rounded: 4 });
  });

  it('matches the worked Purdue example in the NUS calculator (15 credits a semester)', () => {
    const purdue = { hostCredits: 15, nusUnits: 20 };
    expect([2, 3, 3, 2, 4].map((c) => convertCredits(c, purdue)!.rounded)).toEqual([3, 4, 4, 3, 6]);
  });

  it('gives nothing without host credits or a usable rate', () => {
    expect(convertCredits(null, ects)).toBeNull();
    expect(convertCredits(6, null)).toBeNull();
    expect(convertCredits(6, { hostCredits: 0, nusUnits: 20 })).toBeNull();
    expect(convertCredits(6, { hostCredits: 30, nusUnits: 0 })).toBeNull();
  });
});

describe('semesterExchangeSummary', () => {
  it('totals host credits, converts them with the saved rate and flags a gap', () => {
    const p = plan({
      exchangeSems: ['Y3S1'],
      exchangeCredit: { Y3S1: { system: 'ECTS', ...ects } },
      modules: [ex('CS3230', 4, 7.5, 'approved'), ex('CS3243', 4, 7.5), ex('IS3150', 4, null)],
      slots: [{ id: 's1', sem: 'Y3S1', units: 4, category: 'UE', label: 'UE', detail: '', programme: '', codes: [], kind: 'exchange' }],
    });
    const s = semesterExchangeSummary(p, 'Y3S1');
    expect(s).toMatchObject({ hostCredits: 15, missingCredits: 1, plannedUnits: 12, comparedUnits: 8, approvedUnits: 4, totalUnits: 16 });
    expect(s.converted).toEqual({ raw: 10, rounded: 10 });
    // 10u converted against 8u planned
    expect(s.mismatch).toBe(true);
  });

  it('sums each course rounded up, and takes a given rate when nothing is saved', () => {
    const p = plan({ modules: [ex('CS3230', 4, 6)] });
    expect(semesterExchangeSummary(p, 'Y3S1').converted).toBeNull();
    const s = semesterExchangeSummary(p, 'Y3S1', ects);
    expect(s.converted?.raw).toBe(4);
    expect(s.mismatch).toBe(false);
    const purdue = plan({ modules: [ex('A', 3, 2), ex('B', 4, 3), ex('C', 4, 3), ex('D', 3, 2), ex('E', 6, 4)] });
    const t = semesterExchangeSummary(purdue, 'Y3S1', { hostCredits: 15, nusUnits: 20 });
    expect(t.converted?.rounded).toBe(20);
    expect(t.mismatch).toBe(false);
  });
});

describe('placing a course in or out of an exchange semester', () => {
  it('maps a core course on exchange, and makes it an NUS course again when moved back', () => {
    const m = newModule({ id: 'm', code: 'CS2103T', sem: 'Y3S2', category: 'CORE', predicted: 'A' });
    placeCourse(m, 'Y3S1', ['Y3S1']);
    expect(m).toMatchObject({ sem: 'Y3S1', exchange: true, grading: 'EXCH', category: 'CORE', predicted: '', mappingStatus: 'draft', placement: 'manual' });
    m.hostCourse = 'COMP2100';
    placeCourse(m, 'Y3S2', ['Y3S1']);
    expect(m).toMatchObject({ sem: 'Y3S2', exchange: false, grading: 'G', hostCourse: '', mappingStatus: '' });
  });
});

describe('where a course was taken', () => {
  const inSem = (sem: string) => plan({ modules: [newModule({ id: 'm', code: 'IS3103', sem, category: 'CORE' })], exchangeSems: [], exchangeHosts: {}, slots: [] });

  it('makes the special term an exchange one, and undoes it', () => {
    const p = inSem('Y1ST');
    recordTaken(p, p.modules[0]!, 'exchange');
    expect(p.exchangeSems).toEqual(['Y1ST']);
    expect(p.modules[0]).toMatchObject({ exchange: true, grading: 'EXCH', category: 'CORE' });
    recordTaken(p, p.modules[0]!, 'nus');
    expect(p.exchangeSems).toEqual([]);
    expect(p.modules[0]).toMatchObject({ exchange: false, grading: 'G' });
  });

  it('frees the special term when its only exchange course becomes a winter one', () => {
    const p = inSem('Y1ST');
    recordTaken(p, p.modules[0]!, 'exchange');
    p.modules[0]!.hostCourse = 'COMP2100';
    recordTaken(p, p.modules[0]!, 'winter', 'Y1S1');
    expect(p.exchangeSems).toEqual([]);
    expect(p.modules[0]).toMatchObject({ sem: 'Y1S1', winter: true, hostCourse: 'COMP2100' });
  });

  it('holds summer, winter and SEP together, keeping a winter apart from an SEP before it', () => {
    const at = (id: string, sem: string) => newModule({ id, code: `IS310${id}`, sem, category: 'CORE' });
    const p = plan({ modules: [at('1', 'Y1ST'), at('2', 'Y3S1'), at('3', 'Y3S1')], exchangeSems: [], exchangeHosts: { Y3S1: 'KU Leuven' }, slots: [] });
    const [summer, winter, sep] = p.modules;
    recordTaken(p, summer!, 'exchange');
    recordTaken(p, winter!, 'winter');
    recordTaken(p, sep!, 'exchange');
    expect(p.exchangeSems).toEqual(['Y1ST', 'Y3S1']);
    expect(p.modules.map((m) => [m.sem, takenOf(m)])).toEqual([
      ['Y1ST', 'exchange'],
      ['Y3S2', 'winter'],
      ['Y3S1', 'exchange'],
    ]);
    expect(p.exchangeHosts).toEqual({ Y3S2: 'KU Leuven' });
  });

  it('keeps the semester at NUS for a winter exchange, and out of its workload', async () => {
    const p = inSem('Y2S1');
    recordTaken(p, p.modules[0]!, 'winter');
    expect(p.exchangeSems).toEqual([]);
    expect(p.modules[0]).toMatchObject({ exchange: true, winter: true, grading: 'EXCH' });
    expect([semesterUnits(p, 'Y2S1'), semesterLoad(p, 'Y2S1')]).toEqual([4, 0]);
    const shared = await decodeSharedPlan(await encodePlanForShare(p));
    expect(shared.ok && shared.plan.modules[0]!.winter).toBe(true);
    placeCourse(p.modules[0]!, 'Y3S1', []);
    expect(p.modules[0]!.winter).toBe(true);
    placeCourse(p.modules[0]!, 'Y3ST', []);
    expect(p.modules[0]).toMatchObject({ exchange: false, grading: 'G' });
    expect(p.modules[0]!.winter).toBeUndefined();
  });

  it('counts the semester before the winter break as done, and ignores NUS semesters', () => {
    const p = inSem('Y2S1');
    const check = (opts: object) => checkCourse(p, buildSemesters(2025, 4), 'IS4000', 'Y2S1', () => ({ prereqTree: 'IS3103:D', offered: [2] }), opts).map((i) => i.kind);
    p.currentSem = 'Y2S1';
    expect(check({})).toEqual(['prereq', 'not-offered']);
    // Finished: it did run, but its prerequisites still count.
    p.currentSem = 'Y3S1';
    expect(check({})).toEqual(['prereq']);
    p.currentSem = 'Y2S1';
    expect(check({ exchange: true, winter: true })).toEqual([]);
  });
});

describe('a course added on its own', () => {
  const sems = buildSemesters(2025, 4);
  const space = (id: string, sem: string | null, codes: string[], category = 'UE'): Slot => ({
    id,
    sem,
    units: 4,
    category,
    label: id,
    detail: '',
    programme: 'Specialisation: DPPM',
    codes,
    kind: 'basket',
  });

  it('fills the nearest space that lists it, and takes its programme', () => {
    const p = { slots: [space('far', 'Y4S1', ['IS4262']), space('near', 'Y2S2', ['IS4262']), space('other', 'Y2S2', ['IS4233'])] };
    const m = newModule({ id: 'm', code: 'IS4262', sem: 'Y2S2', category: 'UE' });
    expect(fillOpenSpace(p, m, sems)?.id).toBe('near');
    expect(p.slots.map((s) => s.id)).toEqual(['far', 'other']);
    expect(m.programmes).toEqual(['Specialisation: DPPM']);
  });

  it('leaves unrestricted elective spaces and exchange courses alone', () => {
    const p = { slots: [space('ue', 'Y2S2', [])] };
    expect(fillOpenSpace(p, newModule({ id: 'a', code: 'XX1000', sem: 'Y2S2', category: 'UE' }), sems)).toBeNull();
    const q = { slots: [space('x', 'Y2S2', ['IS4262'])] };
    expect(fillOpenSpace(q, newModule({ id: 'b', code: 'IS4262', sem: 'Y2S2', exchange: true, grading: 'EXCH' }), sems)).toBeNull();
  });
});
