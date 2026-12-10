import { emptyPlan, planSchema } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { newModule } from '@plannerpromax/domain';
import {
  additionalOptions,
  additionalParts,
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
