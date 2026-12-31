import { emptyPlan, newModule, planSchema, type Plan } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import {
  buildDraftPlan,
  draftToPlanContent,
  emptyCombination,
  nusCollegeOffer,
  requirementProgress,
  resolveDegree,
  suggestedCategory,
  switchNusCollege,
  switchUtcp,
  utcpAvailable,
  type SetupAnswers,
} from '../src';
import { loadConfig } from './load';

const data = loadConfig();

let n = 0;
const newId = () => `new${n++}`;

function answers(degreeId: string, extra: Partial<SetupAnswers> = {}): SetupAnswers {
  return { matricYear: 2025, degreeId, combination: emptyCombination(), currentSem: 'Y1S1', exchangeSems: [], internships: [], history: [], prefer: [], ...extra };
}

/** A plan made by setup, then `added` courses taken in unrestricted elective spaces, as a student would. */
function made(a: SetupAnswers, added: { code: string; sem: string; grade?: 'A' }[] = []): Plan {
  const content = draftToPlanContent(data, a, buildDraftPlan(data, a)!, newId);
  const plan = emptyPlan({ id: 'p', name: 'P', matricYear: a.matricYear, degreeId: a.degreeId, currentSem: a.currentSem });
  Object.assign(plan, content, { combination: a.combination, exchangeSems: a.exchangeSems });
  for (const c of added) {
    plan.modules.push(newModule({ id: newId(), code: c.code, sem: c.sem, units: 4, category: 'UE', grade: c.grade ?? '', final: !!c.grade }));
    const space = plan.slots.findIndex((s) => s.category === 'UE' && s.kind === 'elective' && s.programme === 'Primary degree');
    if (space >= 0) plan.slots.splice(space, 1);
  }
  return plan;
}

const lines = (plan: Plan) => requirementProgress(data, plan)!.units.map((u) => ({ id: u.id, target: u.target, chosen: u.done + u.planned + u.toPick }));
const facts = (plan: Plan) => plan.modules.map((m) => ({ id: m.id, code: m.code, sem: m.sem, grade: m.grade, units: m.units }));
const others = (plan: Plan) => plan.slots.filter((s) => s.kind !== 'elective' || s.programme !== 'Primary degree');
const categoryOf = (plan: Plan, code: string) => plan.modules.find((m) => m.code === code)?.category;

const nusCourses = [
  { code: 'NTW2001', sem: 'Y1S1', grade: 'A' as const },
  { code: 'NSW2001', sem: 'Y1S2' },
  { code: 'GEA1000N', sem: 'Y1S1' },
  { code: 'NHS2001', sem: 'Y2S1' },
  { code: 'NST2001', sem: 'Y2S2' },
];
const cases: [string, Plan][] = [
  ['CHS Economics, nothing extra', made(answers('chs-fass-economics'))],
  ['CHS Economics with NUSC courses in UE', made(answers('chs-fass-economics', { currentSem: 'Y2S1' }), nusCourses)],
  ['CS with a minor', made(answers('soc-cs', { combination: { ...emptyCombination(), minors: ['minor-economics'] } }))],
  ['CHS Economics with exchange', made(answers('chs-fass-economics', { exchangeSems: ['Y3S1'] }))],
  ['CS with NUSC courses in UE', made(answers('soc-cs'), nusCourses)],
  ['BZA with NUSC courses in UE', made(answers('soc-bza', { currentSem: 'Y2S1' }), nusCourses)],
];

describe.each(cases)('switching an existing plan: %s', (_name, before) => {
  const original = structuredClone(before);
  const on = switchNusCollege(data, before, true, newId);
  const off = switchNusCollege(data, on, false, newId);

  it('leaves the plan passed in alone', () => expect(before).toEqual(original));

  it('fills every requirement exactly, up to the degree total', () => {
    const r = requirementProgress(data, on)!;
    expect(lines(on).map((u) => [u.id, u.chosen])).toEqual(lines(on).map((u) => [u.id, u.target]));
    expect(r.total.done + r.total.planned + r.total.toPick).toBe(r.degree.totalUnits);
    expect(r.unneeded).toEqual([]);
  });

  it('keeps every course, semester and grade, and everyone else’s spaces', () => {
    expect(facts(on)).toEqual(facts(before));
    expect(others(on)).toEqual(others(before));
    expect(new Set(on.slots.map((s) => s.id)).size).toBe(on.slots.length);
  });

  it('switches back to the same totals', () => {
    expect(off.combination).not.toHaveProperty('nusCollege');
    expect(facts(off)).toEqual(facts(before));
    expect(others(off)).toEqual(others(before));
    expect(lines(off)).toEqual(lines(before));
  });
});

describe('courses on switching', () => {
  it('counts NUS College courses in their rows, and back as before', () => {
    const before = cases[1]![1];
    const on = switchNusCollege(data, before, true, newId);
    expect(['NTW2001', 'NSW2001', 'GEA1000N', 'NHS2001', 'NST2001'].map((c) => categoryOf(on, c))).toEqual(['NUSC-TWW', 'NUSC-USW', 'NUSC-RWD', 'NUSC-HSS', 'NUSC-ST']);
    // A home compulsory course NUS College replaces is now an elective.
    expect(categoryOf(on, 'HSH1000')).toBe('UE');
    const off = switchNusCollege(data, on, false, newId);
    expect(categoryOf(off, 'HSH1000')).toBe(categoryOf(before, 'HSH1000'));
    expect(off.modules.filter((m) => m.category.startsWith('NUSC'))).toEqual([]);
  });

  it('moves BT1101 to the major for Business Analytics, and keeps a chosen major category', () => {
    const before = cases.find(([name]) => name.startsWith('BZA'))![1];
    const chosen = before.modules.find((m) => m.category === 'CORE' && m.code !== 'BT1101')!;
    const on = switchNusCollege(data, before, true, newId);
    expect(categoryOf(on, 'BT1101')).toBe('CORE');
    expect(categoryOf(on, chosen.code)).toBe('CORE');
  });

  it('only records the choice for an intake NUS College has not published', () => {
    const before = made({ ...answers('biz-bba'), matricYear: 2026 });
    const on = switchNusCollege(data, before, true, newId);
    expect({ ...on, combination: before.combination }).toEqual(before);
    expect(on.combination?.nusCollege).toBe(true);
  });
});

it('leaves exchange and minor spaces alone, even when they are more electives than the degree now has', () => {
  const before = made(answers('soc-cs', { exchangeSems: ['Y3S1'], combination: { ...emptyCombination(), minors: ['minor-economics'] } }));
  const on = switchNusCollege(data, before, true, newId);
  expect(others(on)).toEqual(others(before));
  expect(lines(on).filter((u) => u.chosen !== u.target)).toEqual([{ id: 'ue', target: 20, chosen: 32 }]);
  expect(on.slots.filter((s) => s.category === 'UE' && s.kind === 'elective' && s.programme === 'Primary degree')).toEqual([]);
});

it('keeps replaced compulsory courses as electives, even past what PPE has room for', () => {
  const before = made(answers('chs-fass-ppe'));
  const on = switchNusCollege(data, before, true, newId);
  expect(lines(on).filter((u) => u.chosen !== u.target)).toEqual([{ id: 'ue', target: 4, chosen: 8 }]);
  expect(facts(on)).toEqual(facts(before));
});

it('drafts NUS College with a second degree', () => {
  const a = answers('soc-cs', { combination: { ...emptyCombination(), nusCollege: true, secondDegree: 'biz-bba' } });
  const plan = made(a);
  const r = requirementProgress(data, plan)!;
  expect(r.units.some((u) => u.id.startsWith('nusc-'))).toBe(true);
  expect(r.parts.map((p) => p.kind)).toContain('Second degree');
});

describe('GE courses after switching a college on and off again', () => {
  /** A plan with its GE pillars taken, one of them as two halves. */
  const taken = (degreeId: string) => {
    const a = { matricYear: 2025, degreeId, combination: emptyCombination(), currentSem: 'Y2S2', exchangeSems: [], internships: [], history: [], prefer: [] };
    const plan = planSchema.parse({
      ...emptyPlan({ id: 'p', name: 'GE', matricYear: 2025, degreeId, currentSem: 'Y2S2' }),
      combination: emptyCombination(),
      ...draftToPlanContent(data, a, buildDraftPlan(data, a)!, newId),
    });
    const ge: [string, string, number][] = [
      ['GEC1015', 'Y1S1', 4],
      ['GESS1025', 'Y2S1', 4],
      ['GEN2061X', 'Y2S1', 2],
      ['GEN2061X', 'Y2S2', 2],
    ];
    for (const [code, sem, units] of ge) {
      const category = suggestedCategory(data, plan, code);
      plan.slots = plan.slots.filter((s) => s.category !== category || category === 'UE');
      plan.modules.push(newModule({ id: newId(), code, sem, units, category }));
    }
    return plan;
  };
  const ge = (p: Plan) => p.modules.filter((m) => /^GE[CSN]/.test(m.code)).map((m) => `${m.code} ${m.category}`);
  const toPlan = (p: Plan) => p.slots.filter((s) => s.category.startsWith('GE-')).map((s) => s.category);

  // Every degree with these three pillars, whatever the faculty.
  const degrees = data.catalogue.faculties
    .flatMap((f) => f.degrees.map((d) => d.id))
    .filter((id) => ['GE-CC', 'GE-SS', 'GE-CN'].every((c) => resolveDegree(data, id, 2025)?.categories[c]) && !!buildDraftPlan(data, answers(id)));

  it('counts them for their pillars again, in every degree', () => {
    let tried = 0;
    for (const id of degrees) {
      const before = taken(id);
      const degree = resolveDegree(data, id, 2025)!;
      const off: Plan[] = [];
      if (utcpAvailable(degree, 'rc4')) {
        const on = switchUtcp(data, before, 'rc4', true, newId);
        off.push(switchUtcp(data, on, undefined, false, newId), switchUtcp(data, on, 'rc4', false, newId));
      }
      if (nusCollegeOffer(data, id, 2025) === 'available') off.push(switchNusCollege(data, switchNusCollege(data, before, true, newId), false, newId));
      for (const after of off) {
        tried++;
        expect(ge(after), id).toEqual(ge(before));
        expect(toPlan(after).sort(), id).toEqual(toPlan(before).sort());
        expect(
          after.slots.reduce((n, s) => n + s.units, 0),
          id,
        ).toBe(before.slots.reduce((n, s) => n + s.units, 0));
      }
    }
    expect(tried).toBeGreaterThan(20);
  }, 30_000);
});
