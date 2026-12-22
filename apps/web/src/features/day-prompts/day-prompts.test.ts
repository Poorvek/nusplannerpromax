import { buildSemesters, emptyPlan, newModule, type Plan } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { dayPrompts } from './day-prompts';

// Matriculated 2025, so Y2S1 is AY2026/27 Sem 1.
const semesters = buildSemesters(2025);
const plan = (over: Partial<Plan> = {}): Plan => ({
  ...emptyPlan({ id: 'p', name: 'P', matricYear: 2025, degreeId: 'soc-is', currentSem: 'Y2S1' }),
  modules: [newModule({ id: 'a', code: 'IS2102', sem: 'Y2S1' })],
  ...over,
});
const at = (sgt: string, p = plan()) => dayPrompts(p, semesters, new Date(`${sgt}:00+08:00`));
const titles = (sgt: string, p?: Plan) => at(sgt, p).map((x) => x.title);

describe('results day', () => {
  it('asks for grades on the day and for two weeks after, not before', () => {
    expect(titles('2026-12-21T23:59')).toEqual([]);
    expect(at('2026-12-22T00:01')[0]).toMatchObject({ title: 'Y2 Sem 1 results are out today', action: { grades: 'Y2S1' } });
    expect(titles('2026-12-23T09:00')).toEqual(['Y2 Sem 1 results are out']);
    expect(titles('2027-01-02T09:00')).toEqual(['Y2 Sem 1 results are out']);
    expect(titles('2027-01-06T09:00')).toEqual([]);
    expect(titles('2026-12-23T09:00', plan({ modules: [] }))).toEqual([]);
  });
  it('asks once more after being dismissed on the day', () => {
    expect(at('2026-12-22T10:00')[0]!.key).not.toBe(at('2026-12-23T10:00')[0]!.key);
    expect(at('2026-12-23T10:00')[0]!.key).toBe(at('2026-12-25T10:00')[0]!.key);
  });
  it('stops once every grade is in, and skips courses on exchange', () => {
    expect(titles('2026-12-22T10:00', plan({ modules: [newModule({ id: 'a', code: 'IS2102', sem: 'Y2S1', grade: 'A', final: true })] }))).toEqual([]);
    expect(titles('2026-12-22T10:00', plan({ modules: [newModule({ id: 'a', code: 'IS2102', sem: 'Y2S1', exchange: true })] }))).toEqual([]);
  });
  it('leaves out faculties with their own dates, but not Nursing', () => {
    for (const degreeId of ['medicine-mbbs', 'dentistry-bds', 'law-llb']) expect(titles('2026-12-22T10:00', plan({ degreeId }))).toEqual([]);
    expect(titles('2026-12-22T10:00', plan({ degreeId: 'nursing-bsc' }))).toHaveLength(1);
  });
});

describe('deadlines and openings', () => {
  const none = plan({ modules: [] });
  it('warns on the last day of S/U until it closes', () => {
    expect(titles('2026-12-24T17:59')).toContain('S/U declaration closes today');
    expect(titles('2026-12-24T18:00')).not.toContain('S/U declaration closes today');
    expect(titles('2026-12-23T12:00')).not.toContain('S/U declaration closes today');
  });
  it('says when a CourseReg round opens and closes, with results out the same day', () => {
    expect(at('2027-01-04T08:00', none)).toMatchObject([
      {
        title: 'Select Courses, Round 2 opens today',
        lines: ['09:00 to 5 Jan, 12:00.', 'GE and UE courses open from this round.', 'Select Courses, Round 1: results at 09:00.'],
      },
    ]);
    expect(titles('2027-01-05T11:00', none)).toEqual(['Select Courses, Round 2 closes today']);
    expect(titles('2027-01-05T12:00', none)).toEqual([]);
  });
  it('treats a one-day round as opening, then closing', () => {
    expect(titles('2027-01-12T08:00', none)).toEqual(['Select Tutorials/Labs, Round 1 opens today']);
    expect(titles('2027-01-12T10:00', none)).toEqual(['Select Tutorials/Labs, Round 1 closes today']);
    expect(titles('2027-01-12T17:00', none)).toEqual([]);
  });
  it('covers the last days to drop', () => {
    expect(titles('2027-01-24T12:00', none)).toEqual(['Last day to drop without a W']);
    expect(titles('2027-02-28T12:00', none)).toEqual(['Last day to drop without an F']);
  });
  it('covers own tasks until they are done, and only exact application dates', () => {
    const task = (done: boolean) => plan({ modules: [], tasks: [{ id: 't', title: 'Submit form', date: '2026-12-15', sem: null, done }] });
    expect(titles('2026-12-15T12:00', task(false))).toEqual(['Submit form']);
    expect(titles('2026-12-15T12:00', task(true))).toEqual([]);
    const sip = { id: 'i', sem: 'Y2ST', name: 'x', code: '' } as unknown as Plan['internships'][number];
    expect(titles('2027-02-04T12:00', plan({ modules: [], degreeId: 'soc-cs', internships: [sip] }))).toEqual([]);
  });
});
