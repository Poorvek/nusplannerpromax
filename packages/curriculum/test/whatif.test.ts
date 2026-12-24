import { emptyPlan, planSchema, type Plan } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { answersFromPlan, assumedHistory, buildDraftPlan, draftToPlanContent, whatIf, type SetupAnswers } from '../src';
import { loadConfig } from './load';

const data = loadConfig();

// A Y2 Sem 1 CS student (AY2024/25 intake) whose earlier semesters were filled in by setup.
const base: SetupAnswers = {
  matricYear: 2024,
  degreeId: 'soc-cs',
  combination: { secondDegree: null, secondMajors: [], minors: [], totalUnits: null },
  currentSem: 'Y2S1',
  exchangeSems: [],
  internships: [],
  history: [],
  prefer: [],
};
const answers: SetupAnswers = { ...base, history: assumedHistory(data, base).map((h) => ({ ...h, grade: '' as const, assumed: true })) };

function planFrom(a: SetupAnswers): Plan {
  let n = 0;
  const content = draftToPlanContent(data, a, buildDraftPlan(data, a)!, () => `m${n++}`);
  return planSchema.parse(
    emptyPlan({ id: 'p1', name: 'My plan', matricYear: a.matricYear, currentSem: a.currentSem, degreeId: a.degreeId, combination: a.combination, ...content }),
  );
}

const plan = planFrom(answers);
const semOf = (p: Plan) => Object.fromEntries(p.modules.map((m) => [m.code, m.sem]));

describe('answersFromPlan', () => {
  it('rebuilds the same course placements', () => {
    const a = answersFromPlan(data, plan);
    expect(a.history.length).toBeGreaterThan(0);
    expect(a.history.every((h) => h.assumed)).toBe(true);
    expect(semOf(planFrom(a))).toEqual(semOf(plan));
  });
});

describe('whatIf', () => {
  it('adds a minor without touching the plan', () => {
    const before = structuredClone(plan);
    const r = whatIf(data, plan, { kind: 'addMinor', id: 'minor-economics' });
    expect(plan).toEqual(before);
    expect(planSchema.safeParse(r.plan).success).toBe(true);
    expect(r.plan.combination?.minors).toEqual(['minor-economics']);
    expect(r.label).toBe('Minor in Economics');
    expect(r.summary.added).toEqual(['EC1101E']);
    // a choice of courses is a space to fill, as in setup
    expect(r.plan.slots.find((s) => s.label === 'EC2101 / EC2102')).toMatchObject({ programme: 'Minor: Economics', suggest: { code: 'EC2101' } });
    // the minor takes up unrestricted electives rather than adding semesters
    expect(r.summary.after.freeElectives).toBeLessThan(r.summary.before.freeElectives);
    expect(r.summary.after.graduation).toBe('Y4S2');
    expect(r.summary.added.every((c) => !before.modules.some((m) => m.code === c))).toBe(true);
    expect(r.summary.removed).toEqual([]);
    // past courses keep their semesters
    for (const m of plan.modules.filter((x) => x.assumed)) expect(r.plan.modules.find((x) => x.code === m.code)?.sem).toBe(m.sem);
    expect(r.summary.before.notPlaced).toBe(0);
    expect(r.summary.fits).toBe(true);
    expect(r.summary.verdict).toBe("Fits in 8 semesters. Assumes the 8u you haven't filled in for past semesters is done.");
  });

  it('clears an exchange semester and keeps everything else where it was', () => {
    // a semester that has compulsory courses in it now
    const sem = ['Y2S2', 'Y3S1', 'Y3S2'].find((s) => plan.modules.some((m) => m.sem === s))!;
    const r = whatIf(data, plan, { kind: 'addExchange', sem });
    expect(planSchema.safeParse(r.plan).success).toBe(true);
    expect(r.plan.exchangeSems).toEqual([sem]);
    expect(r.plan.modules.filter((m) => m.sem === sem)).toEqual([]);
    expect(r.plan.slots.some((s) => s.sem === sem && s.kind === 'exchange')).toBe(true);
    const moved = new Set(plan.modules.filter((m) => m.sem === sem).map((m) => m.code));
    expect(moved.size).toBeGreaterThan(0);
    for (const m of plan.modules.filter((x) => !moved.has(x.code))) expect(r.plan.modules.find((x) => x.code === m.code)?.sem).toBe(m.sem);
    expect(r.summary.moved).toBe(moved.size);
    // elective spaces elsewhere stay where the student had them
    const kept = r.plan.slots.filter((s) => plan.slots.some((o) => o.id === s.id));
    expect(kept.length).toBeGreaterThan(plan.slots.length / 2);
    for (const s of kept) expect(s.sem).toBe(plan.slots.find((o) => o.id === s.id)!.sem);
    expect(r.summary.added).toEqual([]);
  });

  it('finishing early empties the last semester and says what no longer fits', () => {
    // only a special term is left after this semester: nothing to give up, and no crash
    const last = { ...plan, currentSem: 'Y4S2', internships: [{ id: 'i', sem: 'Y4ST', name: 'Internship', code: '', period: '', credit: '', notes: '' }] };
    expect(whatIf(data, last, { kind: 'finishEarly' }).summary.verdict).toBe('You are already in your last semester.');
    const r = whatIf(data, plan, { kind: 'finishEarly' });
    expect(planSchema.safeParse(r.plan).success).toBe(true);
    expect(r.summary.before.graduation).toBe('Y4S2');
    expect(r.plan.modules.filter((m) => m.sem === 'Y4S2')).toEqual([]);
    expect(r.plan.slots.filter((s) => s.sem === 'Y4S2')).toEqual([]);
    if (r.summary.fits) {
      expect(r.summary.after.graduation).toBe('Y4S1');
      expect(r.summary.verdict).toBe('Fits in 7 semesters');
    } else {
      expect(r.summary.after.notPlaced).toBeGreaterThan(0);
      expect(r.summary.verdict).toMatch(/^\d+u won't fit/);
    }
    expect(r.summary.after.semesterCount).toBeLessThanOrEqual(7);
  });

  it('refuses changes that make no sense, leaving the plan as it is', () => {
    const r = whatIf(data, plan, { kind: 'dropMinor', id: 'minor-mathematics' });
    expect(r.summary.applied).toBe(false);
    expect(r.summary.verdict).toBe('This minor is not in your plan.');
    expect(r.plan).toEqual(plan);
    expect(whatIf(data, plan, { kind: 'addExchange', sem: 'Y1S2' }).summary.verdict).toBe('Y1 Sem 2 is already past.');
  });

  it('dropping a minor removes its courses', () => {
    const withMinor = whatIf(data, plan, { kind: 'addMinor', id: 'minor-economics' }).plan;
    const r = whatIf(data, withMinor, { kind: 'dropMinor', id: 'minor-economics' });
    expect(r.plan.combination?.minors).toEqual([]);
    expect(r.summary.removed).toEqual(['EC1101E']);
    expect(r.plan.slots.some((s) => s.programme === 'Minor: Economics')).toBe(false);
    expect(semOf(r.plan)).toEqual(semOf(plan));
    expect(r.plan.modules.some((m) => m.programmes.every((p) => p.startsWith('Minor:')) && m.programmes.length > 0)).toBe(false);
  });
});

describe('answersFromPlan keeps categories', () => {
  it('keeps what a past course counts towards', () => {
    const p = structuredClone(plan);
    const past = p.modules.find((m) => m.sem === 'Y1S1')!;
    past.category = 'GE-CE';
    expect(answersFromPlan(data, p).history.find((h) => h.code === past.code)?.category).toBe('GE-CE');
  });
});
