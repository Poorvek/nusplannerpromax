import { buildSemesters, emptyPlan, newModule, type CourseFacts, type Plan, type PlanModule, type Slot } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { compareUniversities } from './compare-universities';
import { mapIdeas } from './map-ideas';

const mod = (code: string, sem: string, o: Partial<PlanModule> = {}) => newModule({ id: code, code, sem, ...o });
const slot = (id: string, sem: string, o: Partial<Slot> = {}): Slot => ({
  id,
  sem,
  units: 4,
  category: 'UE',
  label: id,
  detail: '',
  programme: 'Primary degree',
  codes: [],
  kind: 'elective',
  ...o,
});
const semesters = buildSemesters(2024, 4);
const FACTS: Record<string, CourseFacts> = {
  AA3001: { offered: [1] },
  BB3001: { offered: [2] },
  CC3001: { offered: [1, 2] },
  CC4001: { offered: [1, 2], prereqTree: 'CC3001' },
  DD4001: { offered: [1, 2], prereqTree: 'DD9999' },
};
const ideas = (o: Partial<Plan>, sem = 'Y3S1', unneeded = new Set<string>()) =>
  mapIdeas(emptyPlan({ id: 'p', name: 'p', matricYear: 2024, currentSem: 'Y2S1', exchangeSems: ['Y3S1'], ...o }), semesters, sem, (c) => FACTS[c], {
    label: (s) => s,
    unneeded,
  }).map((i) => [i.key, i.why]);

describe('what to map', () => {
  it('ranks courses in the way first, then flexible requirements, then planned courses, with depended-on ones last', () => {
    expect(
      ideas(
        {
          modules: [
            mod('CC3001', 'Y3S2'),
            mod('CC4001', 'Y4S1'),
            mod('BB3001', 'Y3S2'),
            mod('AA3001', 'Y3S1'),
            mod('DD4001', 'Y4S1'),
            mod('EE1001', 'Y2S2'),
            mod('FF4001', 'Y4S2', { title: 'Honours Thesis' }),
          ],
          slots: [slot('UE', 'Y4S1'), slot('UE 2', 'Y4S2', { label: 'UE' }), slot('Basket', 'Y4S1', { category: 'MIN', codes: ['A', 'B'] }), slot('Spare', 'Y4S1')],
        },
        'Y3S1',
        new Set(['Spare']),
      ),
    ).toEqual([
      ['AA3001', 'You’re away, and NUS only runs it in Sem 1'],
      ['UE', 'Any course can fill it · from Y4S1'],
      ['Basket', '2 NUS courses can fill it · from Y4S1'],
      ['BB3001', 'NUS only runs it in Sem 2'],
      ['CC3001', 'CC4001 needs it, so get it approved early'],
    ]);
  });

  it('leaves a winter semester’s own courses at NUS, and has nothing to add for a past exchange', () => {
    expect(ideas({ exchangeSems: [], modules: [mod('AA3001', 'Y3S1')] })).toEqual([]);
    expect(ideas({ currentSem: 'Y3S2', modules: [mod('BB3001', 'Y4S2')] })).toEqual([]);
  });
});

it('compares what each university covers', () => {
  const opt = { hostCredits: null, hostFallback: '', units: 5 };
  const p = emptyPlan({
    id: 'p',
    name: 'p',
    matricYear: 2024,
    exchangeSems: ['Y3S1'],
    exchangeHosts: { Y3S1: 'KTH' },
    modules: [
      mod('A', 'Y3S1', {
        exchange: true,
        grading: 'EXCH',
        hostCourse: 'X',
        mappingStatus: 'approved',
        hostOptions: { Delft: { ...opt, hostCourse: 'Y', mappingStatus: 'draft' } },
      }),
      mod('B', 'Y3S1', { exchange: true, grading: 'EXCH', hostOptions: { Delft: { ...opt, hostCourse: 'Z', mappingStatus: 'rejected' } } }),
    ],
  });
  expect(compareUniversities(p, 'Y3S1', ['KTH', 'Delft', 'ETH']).map((u) => [u.name, u.mapped, u.units, u.approved])).toEqual([
    ['KTH', 1, 4, 4],
    ['Delft', 1, 5, 0],
    ['ETH', 0, 0, 0],
  ]);
});
