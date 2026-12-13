import { describe, expect, it } from 'vitest';
import { assumedHistory, buildDraftPlan, draftToPlanContent, HARD_CAP, type SetupAnswers } from '../src';
import { loadConfig } from './load';

const data = loadConfig();

// The walkthrough: Y3 CS student, AY2024/25 intake, Math minor, exchange Y3S2, ATAP Y4S1, one past course entered.
const senior: SetupAnswers = {
  matricYear: 2024,
  degreeId: 'soc-cs',
  combination: { secondDegree: null, secondMajors: [], minors: ['minor-mathematics'], totalUnits: null },
  currentSem: 'Y3S1',
  exchangeSems: ['Y3S2'],
  internships: [{ sem: 'Y4S1', name: 'ATAP', units: 12, code: 'CP3880' }],
  history: [{ code: 'CS1101S', title: 'Programming Methodology', units: 4, sem: 'Y1S1', grade: '' }],
  prefer: [],
};

describe('assumedHistory', () => {
  const assumed = assumedHistory(data, senior);

  it('fills past semesters with the courses the degree would have placed there', () => {
    expect(assumed.length).toBeGreaterThan(5);
    expect(assumed.every((h) => ['Y1S1', 'Y1S2', 'Y1ST', 'Y2S1', 'Y2S2', 'Y2ST'].includes(h.sem))).toBe(true);
    // the course the student entered is not repeated
    expect(assumed.some((h) => h.code === 'CS1101S')).toBe(false);
  });

  it('is empty in the first semester', () => {
    expect(assumedHistory(data, { ...senior, currentSem: 'Y1S1', history: [] })).toEqual([]);
  });

  it('keeps the senior plan within the load cap once assumed courses count as done', () => {
    const before = buildDraftPlan(data, senior)!;
    const after = buildDraftPlan(data, { ...senior, history: [...senior.history, ...assumed.map((h) => ({ ...h, grade: '' as const, assumed: true }))] })!;
    const overflow = (d: typeof before) => d.modules.filter((m) => !m.sem).length;
    expect(overflow(after)).toBeLessThanOrEqual(overflow(before));
    const load = new Map<string, number>();
    for (const m of after.modules) if (m.sem && m.placement !== 'manual') load.set(m.sem, (load.get(m.sem) ?? 0) + m.units);
    for (const units of load.values()) expect(units).toBeLessThanOrEqual(HARD_CAP);
    // nothing from Y1 and Y2 is crammed into the current semester
    expect(after.modules.filter((m) => m.sem === 'Y3S1').reduce((n, m) => n + m.units, 0)).toBeLessThan(
      before.modules.filter((m) => m.sem === 'Y3S1').reduce((n, m) => n + m.units, 0) + 1,
    );
  });
});

describe('elective spaces in past semesters', () => {
  it('counts them as done instead of leaving them unplaced for a Y3S1 student', () => {
    const assumed = assumedHistory(data, senior).map((h) => ({ ...h, grade: '' as const, assumed: true }));
    const d = buildDraftPlan(data, { ...senior, history: [...senior.history, ...assumed] })!;
    const past = ['Y1S1', 'Y1S2', 'Y2S1', 'Y2S2'];
    const pastSlots = d.slots.filter((s) => s.sem && past.includes(s.sem));
    expect(pastSlots.length).toBeGreaterThan(0);
    expect(d.slots.filter((s) => !s.sem && s.kind === 'elective').reduce((n, s) => n + s.units, 0)).toBeLessThanOrEqual(8);
    for (const sem of past) {
      const units = [...assumed.filter((h) => h.sem === sem), ...pastSlots.filter((s) => s.sem === sem)].reduce((n, x) => n + x.units, 0);
      expect(units).toBeLessThanOrEqual(23);
    }
  });
});

describe('draftToPlanContent', () => {
  it('keeps the NUSMods grading basis of past courses', () => {
    const a: SetupAnswers = {
      ...senior,
      history: [
        { code: 'CP2106', title: 'Orbital', units: 4, sem: 'Y1S1', grade: '', csu: true },
        { code: 'GEX1012', title: 'Effective Reasoning', units: 4, sem: 'Y1S1', grade: 'A', csu: false, su: true },
      ],
    };
    let n = 0;
    const { modules } = draftToPlanContent(data, a, buildDraftPlan(data, a)!, () => `m${n++}`);
    expect(modules.find((m) => m.code === 'CP2106')).toMatchObject({ grading: 'CSU' });
    expect(modules.find((m) => m.code === 'GEX1012')).toMatchObject({ grading: 'G', suEligible: true });
  });

  it('marks assumed courses in unchecked semesters, and only those, as guesses', () => {
    const assumed = assumedHistory(data, senior).map((h) => ({ ...h, grade: '' as const, assumed: true }));
    const a: SetupAnswers = { ...senior, history: [...senior.history, ...assumed], reviewedSems: ['Y1S1'] };
    let n = 0;
    const { modules } = draftToPlanContent(data, a, buildDraftPlan(data, a)!, () => `m${n++}`);
    const flagged = modules.filter((m) => m.assumed);
    expect(flagged.map((m) => m.code).sort()).toEqual(
      assumed
        .filter((h) => h.sem !== 'Y1S1')
        .map((h) => h.code)
        .sort(),
    );
    // entered by the student, or in a checked semester: confirmed
    expect(modules.find((m) => m.code === 'CS1101S')?.assumed).toBeUndefined();
    expect(modules.filter((m) => m.sem === 'Y1S1').every((m) => !m.assumed)).toBe(true);
  });
});

describe('courses picked during setup', () => {
  it('fill an elective space in their semester and become plan courses', () => {
    const fresher: SetupAnswers = { ...senior, currentSem: 'Y1S1', exchangeSems: [], internships: [], history: [] };
    const base = buildDraftPlan(data, fresher)!;
    const sem = base.slots.find((s) => s.sem && s.category === 'UE' && s.units === 4)!.sem!;
    const pick = { code: 'MKT1705X', title: 'Principles of Marketing', units: 4, sem, category: 'UE', programmes: [] };
    const d = buildDraftPlan(data, { ...fresher, picks: [pick] })!;
    const unitsIn = (x: typeof d, sem: string) => [...x.modules, ...x.slots].filter((m) => m.sem === sem).reduce((n, m) => n + m.units, 0);
    const ueUnits = (x: typeof d) => x.slots.filter((s) => s.category === 'UE').reduce((n, s) => n + s.units, 0);
    expect(ueUnits(d)).toBe(ueUnits(base) - 4);
    expect(unitsIn(d, sem)).toBe(unitsIn(base, sem));
    expect(d.modules.find((m) => m.code === 'MKT1705X')).toMatchObject({ sem, placement: 'manual' });
    const content = draftToPlanContent(data, { ...fresher, picks: [pick] }, d, () => Math.random().toString(36));
    expect(content.modules.find((m) => m.code === 'MKT1705X')).toMatchObject({ sem, category: 'UE', placement: 'manual' });
  });
});

describe('polytechnic advanced placement credits', () => {
  const fresher: SetupAnswers = { ...senior, currentSem: 'Y1S1', exchangeSems: [], internships: [], history: [] };
  const ue = (d: ReturnType<typeof buildDraftPlan>) => d!.slots.filter((s) => s.category === 'UE').reduce((n, s) => n + s.units, 0);

  it('take 20 units off the unrestricted elective spaces', () => {
    const base = buildDraftPlan(data, fresher)!;
    const poly = buildDraftPlan(data, { ...fresher, apc: { ue: true, courses: [] } })!;
    expect(ue(poly)).toBe(ue(base) - 20);
    expect(poly.slots.some((s) => s.sem === 'Y0S1')).toBe(false);
  });

  it('become finished, ungraded courses before Y1 Sem 1', () => {
    const answers = { ...fresher, apc: { ue: true, courses: [{ code: 'CS1231S', title: 'Discrete Structures', units: 4 }] } };
    const d = buildDraftPlan(data, answers)!;
    expect(d.modules.some((m) => m.code === 'CS1231S')).toBe(false);
    const content = draftToPlanContent(data, answers, d, () => Math.random().toString(36));
    const apc = content.modules.filter((m) => m.sem === 'Y0S1');
    expect(apc.map((m) => m.code).sort()).toEqual(['APC-UE', 'CS1231S']);
    expect(apc.every((m) => m.final && m.grade === 'CS' && m.grading === 'CSU')).toBe(true);
  });
});

describe('courses with options', () => {
  const fresher: SetupAnswers = {
    ...senior,
    matricYear: 2025,
    degreeId: 'fass-economics',
    combination: { secondDegree: null, secondMajors: [], minors: [], totalUnits: null },
    currentSem: 'Y1S1',
    exchangeSems: [],
    internships: [],
    history: [],
  };

  it('become open spaces that suggest the usual course, instead of planned courses', () => {
    const draft = buildDraftPlan(data, fresher)!;
    expect(draft.modules.some((m) => m.choice)).toBe(false);
    const writing = draft.slots.find((s) => s.label === 'Writing')!;
    expect(writing.suggest?.code).toBeTruthy();
    expect(writing.codes).toContain(writing.suggest!.code);
    expect(writing.sem).toBeTruthy();
    const content = draftToPlanContent(data, fresher, draft, () => Math.random().toString(36).slice(2));
    expect(content.slots.find((s) => s.label === 'Writing')?.suggest?.code).toBe(writing.suggest!.code);
  });

  it('are planned once the student picks one, and the space goes away', () => {
    const writing = buildDraftPlan(data, fresher)!.slots.find((s) => s.label === 'Writing')!;
    const other = writing.codes.find((c) => c !== writing.suggest!.code)!;
    const picked = buildDraftPlan(data, { ...fresher, picks: [{ code: other, title: '', units: 4, sem: writing.sem!, category: writing.category, programmes: [] }] })!;
    expect(picked.slots.some((s) => s.label === 'Writing')).toBe(false);
    expect(picked.modules.some((m) => m.code === other)).toBe(true);
  });
});

describe('drafts with add-ons and long prerequisite chains', () => {
  const fresh = (degreeId: string, matricYear: number, combination: Partial<SetupAnswers['combination']> = {}, more: Partial<SetupAnswers> = {}) =>
    buildDraftPlan(data, {
      matricYear,
      degreeId,
      combination: { secondDegree: null, secondMajors: [], minors: [], specialisations: [], totalUnits: null, ...combination },
      currentSem: 'Y1S1',
      exchangeSems: [],
      internships: [],
      history: [],
      prefer: [],
      ...more,
    })!;
  const semOf = (d: ReturnType<typeof fresh>, code: string) => d.semesters.findIndex((s) => s.id === d.modules.find((m) => m.code === code)?.sem);

  it("count a minor's compulsory course towards a degree choice it is one of", () => {
    // HS2907 is compulsory for Geosciences and one of the two CHS interdisciplinary courses.
    const d = fresh('fass-history', 2023, { minors: ['minor-geosciences'] });
    expect(d.modules.find((m) => m.code === 'HS2907')?.programmes).toEqual(expect.arrayContaining(['Primary degree', 'Minor: Geosciences']));
    expect(d.slots.filter((s) => s.label === 'Interdisciplinary courses')).toHaveLength(1);
  });

  it('plan a choice two programmes need, since most of its options would count for only one', () => {
    // CS1010S clears Digital Literacy and is the Computer Science minor's programming course; COS1000 would only clear the first.
    const d = fresh('chs-fos-physics', 2024, { minors: ['minor-computer-science'] });
    expect(d.modules.find((m) => m.code === 'CS1010S')?.programmes).toEqual(expect.arrayContaining(['Primary degree', 'Minor: Computer Science']));
    expect(d.slots.some((s) => s.label === 'Digital Literacy')).toBe(false);
  });

  it('put a specialisation that sits on top of the major in unrestricted electives', () => {
    const d = fresh('fos-food-science-technology', 2024, { specialisations: ['spec-fos-food-science-technology-industrial-applications'] });
    expect(d.modules.find((m) => m.code === 'FST4277')?.category).toBe('UE');
  });

  it('place a course needing two of its prerequisites after both', () => {
    // PC2130 needs both PC1101 and PC2174A.
    const d = fresh('fos-physics', 2024);
    expect(semOf(d, 'PC2130')).toBeGreaterThan(Math.max(semOf(d, 'PC1101'), semOf(d, 'PC2174A')));
  });

  it('start a long chain early enough to finish it', () => {
    // GL1101E, GL2101 (Sem 1), GL2104 (Sem 1), GL4101 (Sem 1) and GL4102 follow one another.
    const d = fresh('fass-global-studies', 2025);
    expect(d.modules.find((m) => m.code === 'GL4101')?.sem).toBeTruthy();
    expect(semOf(d, 'GL4102')).toBeGreaterThan(semOf(d, 'GL4101'));
  });

  it('follow a prerequisite that applies only to some cohorts', () => {
    // AR3328 needs AR2328A from the AY2024/25 intake.
    const d = fresh('cde-architecture', 2025, { specialisations: ['spec-cde-architecture-integrated-design'], minors: ['minor-real-estate'], secondMajors: ['second-physics'] });
    expect(semOf(d, 'AR3328')).toBeGreaterThan(semOf(d, 'AR2328A'));
  });

  it('leave a course unplaced when its prerequisite could not be placed', () => {
    const d = fresh('music-composition', 2024, {}, { exchangeSems: ['Y3S1'], internships: [{ sem: 'Y2ST', name: 'Summer internship', units: 4 }] });
    const after = d.modules.find((m) => m.code === 'MUA4102')!;
    expect(after.sem).toBeNull();
    expect(after.reason).toBe('Needs MUA4101 first, which could not be placed.');
  });

  it('count a minor course towards ID/CD only within its limits', () => {
    // BAIS takes at most one CD course; the Meteorology minor brings three PC courses.
    const d = fresh('soc-bais', 2025, { minors: ['minor-meteorology-and-climate-science'] });
    expect(d.modules.filter((m) => m.category === 'CD')).toHaveLength(1);
  });

  it('count major courses already in the plan towards a minor that lists them', () => {
    // MA2001 is in the DSA major and in the Data Analytics minor's mathematics basket.
    const d = fresh('fos-dsa', 2025, { minors: ['minor-data-analytics'] });
    expect(d.slots.some((s) => s.programme === 'Minor: Data Analytics' && s.kind === 'basket')).toBe(false);
  });

  it('take units past a requirement off the unrestricted electives', () => {
    // Social Work's field practice sits in the common curriculum; the extra 8u count as UE.
    const d = fresh('fass-social-work', 2024);
    const units = [...d.modules, ...d.slots].reduce((n, x) => n + x.units, 0);
    expect(units).toBe(160);
  });
});

describe('pillarFor', () => {
  it('names the pillar a GE course or a recognised substitute clears', async () => {
    const { pillarFor, resolveDegree } = await import('../src');
    const cs = resolveDegree(data, 'soc-cs', 2025)!;
    expect(pillarFor(data, cs, 'CS1010A')).toBe('Digital Literacy');
    expect(pillarFor(data, cs, 'GEC1015')).toBe('Cultures & Connections');
    expect(pillarFor(data, cs, 'CS2030S')).toBeNull();
  });
});
