import { describe, expect, it } from 'vitest';
import {
  buildSemesters,
  checkCourse,
  checkPlan,
  chooseHost,
  completedUnits,
  coveredUnits,
  emptyPlan,
  isDone,
  mappingAt,
  newModule,
  placeCourse,
  planSchema,
  recordTaken,
  semesterUnits,
  switchToBackup,
  type Plan,
  type PlanModule,
} from '../src';

const ex = (o: Partial<PlanModule> = {}) => newModule({ id: 'a', code: 'CS3230', sem: 'Y3S1', exchange: true, grading: 'EXCH', mappingStatus: 'draft', ...o });
const plan = (o: Partial<Plan> = {}) => emptyPlan({ id: 'p', name: 'p', matricYear: 2024, currentSem: 'Y2S1', exchangeSems: ['Y3S1'], exchangeHosts: { Y3S1: 'KTH' }, ...o });
const semesters = buildSemesters(2024, 4);

describe('mappings kept per university', () => {
  it('gives each university its own host course, status, units and rate, and brings them back', () => {
    const p = plan({
      exchangeCredit: { Y3S1: { system: 'ECTS', hostCredits: 24, nusUnits: 20 } },
      modules: [ex({ hostCourse: 'Algorithms', hostCredits: 6, hostFallback: 'Logic', mappingStatus: 'approved', units: 5 })],
    });
    chooseHost(p, 'Y3S1', 'Melbourne');
    expect(p.modules[0]).toMatchObject({ code: 'CS3230', hostCourse: '', hostCredits: null, hostFallback: '', mappingStatus: 'draft' });
    expect(p.exchangeCredit.Y3S1).toBeUndefined();
    Object.assign(p.modules[0]!, { hostCourse: 'Design of Algorithms', units: 4 });
    expect(planSchema.parse(p).modules[0]!.hostOptions?.KTH?.hostCourse).toBe('Algorithms');
    expect(mappingAt(p, p.modules[0]!, 'KTH')?.mappingStatus).toBe('approved');
    expect(mappingAt(p, p.modules[0]!, 'Melbourne')?.hostCourse).toBe('Design of Algorithms');
    expect(mappingAt(p, p.modules[0]!, 'Delft')).toBeNull();

    chooseHost(p, 'Y3S1', 'KTH');
    expect(p.modules[0]).toMatchObject({ hostCourse: 'Algorithms', hostCredits: 6, hostFallback: 'Logic', mappingStatus: 'approved', units: 5 });
    expect(p.exchangeCredit.Y3S1).toEqual({ system: 'ECTS', hostCredits: 24, nusUnits: 20 });
    expect(Object.keys(p.modules[0]!.hostOptions!)).toEqual(['Melbourne']);
  });

  it('gives details typed before a university was chosen to the first one, and never touches a finished course', () => {
    const p = plan({ exchangeHosts: {}, modules: [ex({ hostCourse: 'Algorithms' }), ex({ id: 'b', code: 'CS3231', hostCourse: 'Automata', grade: 'CS', final: true })] });
    chooseHost(p, 'Y3S1', 'KTH');
    expect(p.modules[0]!.hostCourse).toBe('Algorithms');
    chooseHost(p, 'Y3S1', 'Melbourne');
    expect(p.modules.map((m) => m.hostCourse)).toEqual(['', 'Automata']);
  });

  it('starts afresh when a course moves to an exchange at another university', () => {
    const hosts = { Y3S1: 'KTH', Y3S2: 'Melbourne' };
    const p = plan({ exchangeSems: ['Y3S1', 'Y3S2'], exchangeHosts: hosts, modules: [ex({ hostCourse: 'Algorithms' }), ex({ id: 'b', code: 'CS3231', hostCourse: 'Automata' })] });
    placeCourse(p.modules[0]!, 'Y3S2', p.exchangeSems, hosts);
    recordTaken(p, p.modules[1]!, 'exchange', 'Y3S2');
    expect(p.modules.map((m) => [m.hostCourse, m.hostOptions?.KTH?.hostCourse])).toEqual([
      ['', 'Algorithms'],
      ['', 'Automata'],
    ]);
    placeCourse(p.modules[0]!, 'Y4S1', p.exchangeSems, hosts);
    expect(p.modules[0]).toMatchObject({ exchange: false });
    expect(p.modules[0]!.hostOptions).toBeUndefined();
  });
});

describe('rejected mappings', () => {
  const rejected = ex({ mappingStatus: 'rejected', hostCourse: 'Algorithms', hostCredits: 6, hostFallback: 'Logic' });
  it('count towards nothing until a result says otherwise', () => {
    const p = plan({ modules: [rejected, ex({ id: 'b', code: 'CS3231' })] });
    expect([semesterUnits(p, 'Y3S1'), coveredUnits(p)]).toEqual([4, 4]);
    const past = { ...p, currentSem: 'Y4S1' };
    expect(completedUnits(past, semesters)).toBe(4);
    expect(isDone(rejected, past, semesters)).toBe(false);
    expect(isDone({ ...rejected, grade: 'CS', final: true }, past, semesters)).toBe(true);
  });

  it('meet no prerequisite, rule nothing out and raise no course alerts', () => {
    const facts = (code: string) => (code === 'CS4231' ? { prereqTree: 'CS3230', preclusions: ['CS3230'] } : { prereqTree: 'CS9999' });
    const p = plan({ modules: [rejected] });
    expect(checkCourse(p, semesters, 'CS4231', 'Y4S1', facts).map((i) => i.kind)).toEqual(['prereq']);
    expect(checkPlan(p, semesters, facts).size).toBe(0);
  });

  it('can switch to the backup course, which starts as a draft', () => {
    const m = { ...rejected };
    switchToBackup(m);
    expect(m).toMatchObject({ hostCourse: 'Logic', hostFallback: '', hostCredits: null, mappingStatus: 'draft' });
  });
});
