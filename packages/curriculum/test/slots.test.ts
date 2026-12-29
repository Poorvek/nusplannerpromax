import { buildSemesters } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { additionalParts, basketCount, emptyCombination, generatePlan, generateSlots, HARD_CAP, resolveDegree } from '../src';
import { loadConfig } from './load';

const data = loadConfig();

function build(id: string, year: number, o: { minors?: string[]; exchange?: string[]; internships?: { sem: string; units: number; name: string }[] } = {}) {
  const degree = resolveDegree(data, id, year)!;
  const semesters = buildSemesters(year, degree.durationYears);
  const parts = additionalParts(data, { ...emptyCombination(), minors: o.minors ?? [] }, year);
  const blocked = [...(o.exchange ?? []), ...(o.internships ?? []).map((i) => i.sem)];
  const modules = generatePlan({ data, degree, parts, matricYear: year, semesters, currentSem: 'Y1S1', blockedSems: blocked, existingCodes: [] });
  const slots = generateSlots({ degree, parts, semesters, currentSem: 'Y1S1', exchangeSems: o.exchange ?? [], internships: o.internships ?? [], taken: modules.map((d) => ({ category: d.category, units: d.units, sem: d.sem, code: d.code })) });
  return { degree, semesters, modules, slots };
}

describe('generateSlots', () => {
  it('reads basket counts from their wording', () => {
    expect(basketCount('Choose two distinct subjects. Equivalent variants count once.')).toBe(2);
    expect(basketCount('Choose 3 courses')).toBe(3);
    expect(basketCount('Any listed course')).toBeNull();
    expect(basketCount('5 courses (20 units) from the list.')).toBe(5);
    expect(basketCount('Pass any 20 units from this list.')).toBe(5);
    expect(basketCount('Choose2: EN2274, EN3242, EN3248')).toBe(2);
    expect(basketCount('Choose 16 units from PL2131, PL3102, PL3103, PL3104, PL3105, PL3106.')).toBe(4);
    expect(basketCount('Complete 12 units (3 courses) from this list.')).toBe(3);
    expect(basketCount('Complete at least 20 units of AN courses overall')).toBeNull();
    expect(basketCount('At most 8 units from this list')).toBeNull();
    expect(basketCount('Either 5 courses (20 units), or 3 courses (12 units) plus a robotics capstone.')).toBeNull();
  });

  it('fills a BAIS plan to 160 units with the minor, exchange and internship', () => {
    const { modules, slots, semesters } = build('soc-bais', 2025, {
      minors: ['minor-entrepreneurship'],
      exchange: ['Y3S2'],
      internships: [{ sem: 'Y3S1', units: 12, name: 'ATAP' }],
    });
    const total = [...modules, ...slots].reduce((n, x) => n + x.units, 0);
    expect(total).toBe(160);
    const minor = slots.filter((s) => s.programme === 'Minor: Entrepreneurship');
    expect(minor.map((s) => s.label)).toEqual([
      'Entrepreneurship: Foundation basket',
      'Entrepreneurship: Foundation basket',
      'Entrepreneurship: Advanced entrepreneurship',
      'Entrepreneurship: Advanced entrepreneurship',
      'Entrepreneurship: Advanced entrepreneurship',
    ]);
    expect(slots.filter((s) => s.sem === 'Y3S2').every((s) => s.kind === 'exchange')).toBe(true);
    expect(slots.filter((s) => s.sem === 'Y3S2').reduce((n, s) => n + s.units, 0)).toBe(20);
    expect(slots.find((s) => s.kind === 'internship')).toMatchObject({ sem: 'Y3S1', units: 12 });
    const load = new Map<string, number>();
    for (const x of [...modules, ...slots]) if (x.sem) load.set(x.sem, (load.get(x.sem) ?? 0) + x.units);
    for (const s of semesters) expect(load.get(s.id) ?? 0).toBeLessThanOrEqual(HARD_CAP);
    // With a full-time internship and an exchange in Year 3, 128 units share six semesters: two slots cannot fit under 23.
    expect(slots.filter((s) => s.sem === null)).toHaveLength(2);
  });

  it('places everything when the plan fits the load band', () => {
    const { slots } = build('soc-bais', 2025, { minors: ['minor-entrepreneurship'], exchange: ['Y3S2'] });
    expect(slots.every((s) => s.sem !== null)).toBe(true);
    expect(slots.filter((s) => s.kind === 'exchange').every((s) => !s.category.startsWith('GE'))).toBe(true);
  });

  it('never exceeds the load band for any degree in the catalogue', () => {
    for (const f of data.catalogue.faculties) {
      for (const d of f.degrees) {
        if (!resolveDegree(data, d.id, 2025)) continue;
        const { modules, slots } = build(d.id, 2025);
        const load = new Map<string, number>();
        for (const x of [...modules, ...slots]) if (x.sem) load.set(x.sem, (load.get(x.sem) ?? 0) + x.units);
        for (const [sem, units] of load) expect(units, `${d.id} ${sem}`).toBeLessThanOrEqual(HARD_CAP);
      }
    }
  });
});

describe('draftToPlanContent', () => {
  it('produces a plan that passes validation, with history kept as final results', async () => {
    const { buildDraftPlan, draftToPlanContent } = await import('../src');
    const { emptyPlan, planSchema } = await import('@plannerpromax/domain');
    const answers = {
      matricYear: 2025,
      degreeId: 'soc-bais',
      combination: { secondDegree: null, secondMajors: [], minors: ['minor-entrepreneurship'], totalUnits: null },
      currentSem: 'Y2S1',
      exchangeSems: ['Y3S2'],
      internships: [{ sem: 'Y3S1', name: 'ATAP', units: 12 }],
      history: [
        { code: 'IS1108', title: 'Digital Ethics and Data Privacy', units: 4, sem: 'Y1S1', grade: 'A' as const },
        { code: 'GEA1000', title: 'Quantitative Reasoning with Data', units: 4, sem: 'Y1S1', grade: 'S' as const },
      ],
      prefer: [],
    };
    const draft = buildDraftPlan(data, answers)!;
    let n = 0;
    const content = draftToPlanContent(data, answers, draft, () => `id${n++}`);
    const plan = planSchema.parse({ ...emptyPlan({ id: 'p', name: 'Mine', matricYear: 2025 }), ...content, currentSem: 'Y2S1', degreeId: 'soc-bais' });
    expect(plan.modules.filter((m) => m.final).map((m) => m.code)).toEqual(['IS1108', 'GEA1000']);
    expect(plan.modules.filter((m) => m.code === 'IS1108')).toHaveLength(1);
    expect(plan.modules.some((m) => m.placement === 'official')).toBe(true);
    expect(plan.slots.length).toBeGreaterThan(10);
  });
});
