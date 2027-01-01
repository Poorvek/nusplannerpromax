import { emptyPlan, newModule, type Plan, type Slot } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import {
  additionalOptions,
  additionalParts,
  addProgramme,
  aimSpaces,
  basketCount,
  buildDraftPlan,
  draftToPlanContent,
  emptyCombination,
  requirementProgress,
  resolveDegree,
} from '../src';
import { loadConfig } from './load';

const data = loadConfig();
const KEY = { minor: 'minors', major: 'secondMajors', specialisation: 'specialisations' } as const;
const FOUNDATION = 'Entrepreneurship: Foundation basket';
const ADVANCED = 'Entrepreneurship: Advanced entrepreneurship';
const course = (code: string, category = 'UE', sem = 'Y2S1') => newModule({ id: code, code, sem, units: 4, category });

function made(degreeId: string, kind: keyof typeof KEY | null, id = '', history: { code: string; title: string; units: number; sem: string; grade: 'A' }[] = []) {
  let n = 0;
  const newId = () => `x${n++}`;
  const combination = { ...emptyCombination(), ...(kind ? { [KEY[kind]]: [id] } : {}) };
  const a = { matricYear: 2025, degreeId, combination, currentSem: 'Y2S1', exchangeSems: [], internships: [], history, prefer: [] };
  const draft = buildDraftPlan(data, a);
  if (!draft) return null;
  const plan: Plan = { ...emptyPlan({ id: 'p', name: 'P', matricYear: 2025, degreeId, currentSem: 'Y2S1' }), combination, ...draftToPlanContent(data, a, draft, newId) };
  return { plan, newId };
}

describe('a minor with a basket already filled', () => {
  const basket = (label: string) => {
    const b = additionalParts(data, { ...emptyCombination(), minors: ['minor-entrepreneurship'] }, 2025)[0]!.baskets.find((x) => `Entrepreneurship: ${x.name}` === label)!;
    return { label, detail: b.detail!, codes: b.codes! };
  };
  const space = (id: string, sem: string, label: string): Slot => ({ id, sem, units: 4, category: 'UE', programme: 'Minor: Entrepreneurship', kind: 'basket', ...basket(label) });
  const plan = (codes: string[], slots: Slot[]): Plan => ({
    ...emptyPlan({ id: 'p', name: 'P', matricYear: 2025, degreeId: 'soc-bais', currentSem: 'Y2S2' }),
    combination: { ...emptyCombination(), minors: ['minor-entrepreneurship'] },
    modules: codes.map((c) => course(c)),
    slots,
  });
  const labels = (p: Plan) => aimSpaces(data, p).map((s) => s.label);

  it('moves a leftover Foundation space on to the Advanced basket, in the same semester', () => {
    const p = plan(['MKT1705X', 'MNO1706X', 'IS3251'], [space('a', 'Y3S2', ADVANCED), space('f', 'Y4S2', FOUNDATION)]);
    const aimed = aimSpaces(data, p);
    expect(aimed[1]).toEqual({ ...space('f', 'Y4S2', ADVANCED) });
    expect(aimed[0]).toBe(p.slots[0]);
    expect(requirementProgress(data, p)!.unneeded).toEqual([]);
  });

  it('leaves spaces alone while their own basket is short', () => {
    const p = plan(['MKT1705X', 'IS3251'], [space('f', 'Y3S1', FOUNDATION), space('a', 'Y3S2', ADVANCED), space('b', 'Y4S2', ADVANCED)]);
    expect(aimSpaces(data, p)).toBe(p.slots);
  });

  it('keeps the space for a short basket when extra Foundation courses fill the units', () => {
    const p = plan(['MKT1705X', 'MNO1706X', 'BSP1703', 'IS3251', 'BSN3702'], [space('a', 'Y4S2', ADVANCED)]);
    expect(requirementProgress(data, p)!.unneeded).toEqual([]);
  });

  it('frees a space the minor no longer needs for the degree, while the minor is under way', () => {
    const p = plan(['MKT1705X', 'MNO1706X', 'IS3251'], [space('a', 'Y3S2', ADVANCED), space('b', 'Y4S1', ADVANCED), space('f', 'Y4S2', FOUNDATION)]);
    expect(aimSpaces(data, p)[2]).toMatchObject({ id: 'f', sem: 'Y4S2', units: 4, programme: 'Primary degree', label: 'Unrestricted electives', codes: [] });
  });

  it('reserves the right spaces at setup when the degree or past courses already fill part of a basket', () => {
    const { plan: p } = made('soc-bais', 'minor', 'minor-entrepreneurship', [
      { code: 'MNO1706X', title: '', units: 4, sem: 'Y1S1', grade: 'A' },
      { code: 'MKT1705X', title: '', units: 4, sem: 'Y1S2', grade: 'A' },
    ])!;
    const raw = p.slots.filter((s) => s.programme === 'Minor: Entrepreneurship').map((s) => s.label);
    expect(raw).not.toContain(FOUNDATION);
    expect(raw.length).toBeGreaterThan(0);
    expect(labels(p)).toEqual(p.slots.map((s) => s.label));
  });
});

it('turns a degree space for a choice already made into one for any course its requirement takes', () => {
  const { plan } = made('fass-social-work', null) ?? made('chs-fass-psychology', null)!;
  const s = plan.slots.find((x) => x.suggest && x.programme === 'Primary degree')!;
  const r = resolveDegree(data, plan.degreeId!, 2025)!.requirements.find((x) => x.units && x.categories.includes(s.category))!;
  // The same choice twice, then made: the second space has nothing left to ask for.
  const p = { ...plan, modules: [course(s.suggest!.code, s.category)], slots: [s] };
  expect(aimSpaces(data, p)).toEqual([expect.objectContaining({ id: s.id, sem: s.sem, units: s.units, category: s.category, label: r.name, codes: [] })]);
  expect(aimSpaces(data, p)[0]).not.toHaveProperty('suggest');
});

it('never leaves a space for a filled basket while another is short: every programme, any order of picking', () => {
  const problems: string[] = [];
  let tried = 0;
  for (const f of data.catalogue.faculties)
    for (const d of f.degrees) {
      const base = made(d.id, null);
      if (!base) continue;
      for (const kind of ['minor', 'major', 'specialisation'] as const) {
        const all = additionalOptions(data, kind, 2025, d.id);
        for (const o of kind === 'specialisation' ? all : all.filter((_, i) => i % 12 === tried % 12)) {
          tried++;
          const plan = structuredClone(base.plan);
          addProgramme(data, plan, kind, o.id, base.newId);
          const [part] = additionalParts(data, { ...emptyCombination(), [KEY[kind]]: [o.id] }, 2025);
          const check = (when: string) => {
            const p = requirementProgress(data, plan)!;
            const mine = p.parts.find((x) => x.name === part!.name)!;
            const short = mine.baskets.some((b) => b.choose && b.matched.length < b.choose);
            const slots = aimSpaces(data, plan);
            const shown = slots.filter((s) => !p.unneeded.includes(s.id));
            if (slots.reduce((n, s) => n + s.units, 0) !== plan.slots.reduce((n, s) => n + s.units, 0)) problems.push(`${d.id} + ${o.id} ${when}: units changed`);
            if (aimSpaces(data, { ...plan, slots }) !== slots) problems.push(`${d.id} + ${o.id} ${when}: not settled`);
            for (const b of mine.baskets) {
              const n = shown.filter((s) => s.programme === `${mine.kind}: ${mine.name}` && s.label === `${mine.name}: ${b.name}`).length;
              if (b.choose && short && n > Math.max(0, b.choose - b.matched.length))
                problems.push(`${d.id} + ${o.id} ${when}: ${b.name} ${b.matched.length} of ${b.choose}, ${n} spaces`);
            }
          };
          check('when added');
          // Fill each basket in turn without using its spaces, as adding courses elsewhere in the app can.
          for (const b of part!.baskets) {
            const have = new Set(plan.modules.map((m) => m.code));
            for (const c of (b.codes ?? []).filter((x) => !have.has(x)).slice(0, basketCount(b.detail) ?? 0)) plan.modules.push(course(c));
            check(`after ${b.name}`);
          }
        }
      }
    }
  expect(tried).toBeGreaterThan(200);
  expect(problems.slice(0, 15).concat(problems.length > 15 ? [`${problems.length} in all`] : [])).toEqual([]);
}, 30_000);
