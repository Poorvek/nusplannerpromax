import { emptyPlan, planSchema } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { newModule } from '@plannerpromax/domain';
import {
  additionalOptions,
  additionalParts,
  basketCount,
  buildDraftPlan,
  draftToPlanContent,
  emptyCombination,
  requirementProgress,
  suggestedCategory,
  whatIf,
  type SetupAnswers,
} from '../src';
import { loadConfig } from './load';

const data = loadConfig();
const names = (degree: string, year = 2025) => additionalOptions(data, 'specialisation', year, degree).map((p) => p.name);

const fresher = (degreeId: string, specialisations: string[] = []): SetupAnswers => ({
  matricYear: 2025,
  degreeId,
  combination: { ...emptyCombination(), specialisations },
  currentSem: 'Y1S1',
  exchangeSems: [],
  internships: [],
  history: [],
  prefer: [],
});

describe('specialisations', () => {
  it('are offered only to students of a degree that has them', () => {
    expect(names('soc-cs')).toEqual(expect.arrayContaining(['Algorithms & Theory', 'Human-Computer Interaction']));
    expect(names('fos-mathematics')).toHaveLength(2);
    expect(names('chs-fos-mathematics')).toEqual(names('fos-mathematics'));
    expect(names('fass-economics')).toEqual([]);
    // CDE specialisations follow the AY2025/26 curriculum, so earlier cohorts are not offered them.
    expect(names('cde-mechanical-engineering', 2024)).toEqual([]);
    expect(names('cde-mechanical-engineering').length).toBeGreaterThan(0);
  });

  it('track their own courses as an add-on', () => {
    const [part] = additionalParts(data, { ...emptyCombination(), specialisations: ['spec-fos-mathematics-pure-mathematics'] }, 2025);
    expect(part).toMatchObject({ kind: 'Specialisation', name: 'Pure Mathematics', units: 20 });
  });

  it('put their spaces where their courses count', () => {
    const slots = (id: string, degree: string) => buildDraftPlan(data, fresher(degree, [id]))!.slots.filter((s) => s.programme.startsWith('Specialisation'));
    // CS focus-area courses are CS major electives.
    const cs = slots('spec-soc-cs-algorithms-and-theory', 'soc-cs');
    expect(cs.length).toBeGreaterThan(0);
    expect(cs.every((s) => s.category === 'PE')).toBe(true);
    // CDE specialisations are read in unrestricted electives.
    const me = slots(
      names('cde-mechanical-engineering').length ? additionalOptions(data, 'specialisation', 2025, 'cde-mechanical-engineering')[0]!.id : '',
      'cde-mechanical-engineering',
    );
    expect(me.every((s) => s.category === 'UE' || s.category === 'CORE')).toBe(true);
  });

  it('on top of the major, use unrestricted electives', () => {
    const slots = buildDraftPlan(data, fresher('fos-mathematics', ['spec-fos-mathematics-pure-mathematics']))!.slots.filter((s) => s.programme.startsWith('Specialisation'));
    expect(slots.length).toBeGreaterThan(0);
    expect(slots.every((s) => s.category === 'UE')).toBe(true);
  });

  it('can be tried in What if', () => {
    const a = fresher('soc-cs');
    let n = 0;
    const content = draftToPlanContent(data, a, buildDraftPlan(data, a)!, () => `m${n++}`);
    const plan = planSchema.parse(emptyPlan({ id: 'p1', name: 'My plan', matricYear: 2025, currentSem: 'Y1S1', degreeId: 'soc-cs', combination: a.combination, ...content }));
    const r = whatIf(data, plan, { kind: 'addSpecialisation', id: 'spec-soc-cs-algorithms-and-theory' });
    expect(r.label).toBe('Specialisation in Algorithms & Theory');
    expect(r.plan.combination?.specialisations).toEqual(['spec-soc-cs-algorithms-and-theory']);
    expect(planSchema.safeParse(r.plan).success).toBe(true);
    expect(whatIf(data, r.plan, { kind: 'addSpecialisation', id: 'spec-soc-cs-algorithms-and-theory' }).summary.verdict).toBe('You already have this specialisation.');
  });

  it('lose a space when one of their courses is added directly', () => {
    const a = fresher('soc-bais', ['spec-soc-bais-digital-product-and-platform-management']);
    let n = 0;
    const content = draftToPlanContent(data, a, buildDraftPlan(data, a)!, () => `x${n++}`);
    const plan = { ...emptyPlan({ id: 'p', name: 'P', matricYear: 2025, degreeId: 'soc-bais' }), ...content, combination: { ...a.combination, totalUnits: null } };
    const spaces = plan.slots.filter((s) => s.programme.startsWith('Specialisation'));
    expect(requirementProgress(data, plan)!.unneeded.filter((id) => spaces.some((s) => s.id === id))).toEqual([]);
    plan.modules = [...plan.modules, newModule({ id: 'added', code: 'IS3150', sem: 'Y2S2', units: 4, category: suggestedCategory(data, plan, 'IS3150') })];
    expect(requirementProgress(data, plan)!.unneeded.filter((id) => spaces.some((s) => s.id === id))).toHaveLength(1);
  });
});

describe('specialisation course counts', () => {
  const planWith = (codes: string[]) => {
    const a = fresher('soc-bais', ['spec-soc-bais-digital-product-and-platform-management']);
    const base = { ...emptyPlan({ id: 'p', name: 'P', matricYear: 2025, degreeId: 'soc-bais' }), combination: { ...a.combination, totalUnits: null } };
    const modules = codes.map((code, i) => newModule({ id: `m${i}`, code, sem: 'Y3S1', units: 4, category: suggestedCategory(data, base, code) }));
    return { ...base, modules };
  };
  const dppm = (codes: string[]) => requirementProgress(data, planWith(codes))!.parts.find((p) => p.name === 'Digital Product and Platform Management')!;

  it('BAIS Digital Product and Platform Management needs 5 courses (20 units) from its list', () => {
    const three = dppm(['IS3150', 'IS3240', 'IS4236']);
    expect(three.units).toBe(20);
    expect(three.baskets).toHaveLength(1);
    expect(three.baskets[0]).toMatchObject({ choose: 5, matched: ['IS3150', 'IS3240', 'IS4236'], status: 'missing' });

    const five = dppm(['IS3150', 'IS3240', 'IS4236', 'IS4243', 'IS4250']);
    expect(five.baskets[0]).toMatchObject({ choose: 5, status: 'planned' });
    expect(five.doneUnits + five.plannedUnits).toBe(20);
  });

  it('BAIS specialisation courses still count as programme electives too', () => {
    const plan = planWith(['IS3150', 'IS3240', 'IS4236', 'IS4243', 'IS4250']);
    expect(plan.modules.every((m) => m.category === 'PE')).toBe(true);
  });

  // These have alternative routes or units that float between lists, which a per-list course count can't express.
  const ALTERNATIVE_ROUTES = new Set([
    'spec-cde-computer-engineering-robotics',
    'spec-cde-electrical-engineering-robotics',
    'spec-cde-biomedical-engineering-robotics',
    'spec-cde-mechanical-engineering-robotics',
    'spec-cde-materials-science-engineering-robotics',
    'spec-cde-mechanical-engineering-energy-and-sustainability',
    'spec-cde-industrial-systems-engineering-sustainability-analytics',
    'spec-cde-materials-science-engineering-nanostructured-materials-nanotechnology',
    'spec-fos-statistics-data-science',
    'spec-fos-statistics-finance-business-statistics',
    'spec-fos-dsa-operations-research',
    'spec-fos-dsa-statistical-methodology',
  ]);

  it('no specialisation asks for fewer units than its total', () => {
    const short: string[] = [];
    for (const s of data.additional.specialisations ?? []) {
      if (ALTERNATIVE_ROUTES.has(s.id)) continue;
      for (const v of s.versions ?? []) {
        const required = (v.required ?? []).reduce((n, g) => n + (g.units ?? 4 * (g.choose ?? 1)), 0);
        const baskets = (v.baskets ?? []).reduce((n, b) => n + 4 * (basketCount(b.detail) ?? 1), 0);
        if (required + baskets < (v.units ?? s.minimumUnits ?? 0)) short.push(`${s.id} (${v.fromYear}): ${required + baskets}/${v.units}u`);
      }
    }
    expect(short).toEqual([]);
  });
});

it('leaves out programmes NUS closes to the degree', () => {
  const minors = (degree: string) => additionalOptions(data, 'minor', 2025, degree).map((p) => p.id);
  expect(minors('soc-cs')).not.toContain('minor-computer-science');
  expect(minors('fass-economics')).toContain('minor-computer-science');
});
