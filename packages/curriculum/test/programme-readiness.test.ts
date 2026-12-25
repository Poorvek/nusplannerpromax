import { buildSemesters, emptyPlan, evaluatePrereq, planSchema, semesterUnits, unitBreakdown, type Plan, type PrereqTree } from '@plannerpromax/domain';
import { expect, it } from 'vitest';
import {
  additionalOptions,
  assumedHistory,
  allocationCategories,
  buildDraftPlan,
  courseInfo,
  draftToPlanContent,
  emptyCombination,
  loadBand,
  requirementProgress,
  resolveDegree,
  type Combination,
  type SetupAnswers,
} from '../src';
import { loadConfig } from './load';

/**
 * Readiness audit: drafts a plan the way setup does for every in-scope degree and cohort, alone and with each
 * specialisation, minor and second major, and checks what a student would see. Known research gaps are listed in KNOWN.
 */
const data = loadConfig();
const COHORTS = [2023, 2024, 2025, 2026];

/** Medicine and Dentistry are not planned by units, so there is nothing to draft. */
const OUT_OF_SCOPE_FACULTIES = new Set(['medicine', 'dentistry']);

const degrees = data.catalogue.faculties.filter((f) => !OUT_OF_SCOPE_FACULTIES.has(f.id)).flatMap((f) => f.degrees);

const DOUBLE_DEGREES: [string, string][] = [
  ['soc-cs', 'biz-bba'],
  ['fass-economics', 'biz-bba'],
  ['law-llb', 'fass-economics'],
  ['cde-mechanical-engineering', 'biz-bba'],
  ['fos-mathematics', 'soc-cs'],
  ['biz-accountancy', 'law-llb'],
];

/** A fresh plan, built the way the setup wizard builds one: a first-semester student unless `situation` says otherwise. */
function freshPlan(degreeId: string, year: number, combination: Partial<Combination> = {}, situation: Partial<SetupAnswers> = {}): Plan | null {
  const a: SetupAnswers = {
    matricYear: year,
    degreeId,
    combination: { ...emptyCombination(), ...combination },
    currentSem: 'Y1S1',
    exchangeSems: [],
    internships: [],
    history: [],
    prefer: [],
    pinned: {},
    ...situation,
  };
  // A student further in ticks the usual courses of the semesters behind them, as setup suggests.
  if (a.currentSem !== 'Y1S1') a.history = assumedHistory(data, a).map((h) => ({ code: h.code, title: h.title, units: h.units, sem: h.sem, grade: '' as const }));
  const draft = buildDraftPlan(data, a);
  if (!draft) return null;
  let n = 0;
  const content = draftToPlanContent(data, a, draft, () => `id${n++}`);
  return planSchema.parse(
    emptyPlan({
      id: 'p',
      name: 'P',
      matricYear: year,
      currentSem: a.currentSem,
      degreeId,
      combination: a.combination,
      exchangeSems: a.exchangeSems,
      internships: a.internships.map((i, k) => ({ id: `i${k}`, sem: i.sem, name: i.name, code: i.code ?? '', period: '', credit: `${i.units} units`, notes: '' })),
      suTotal: draft.degree.suDefaults?.total ?? 32,
      suCarryCap: draft.degree.suDefaults?.carryCap ?? 12,
      ...content,
    }),
  );
}

/** Every invariant a fresh plan should meet. Returns causes (stable text, used for grouping) with a detail each. */
function check(plan: Plan): { cause: string; detail: string }[] {
  const out: { cause: string; detail: string }[] = [];
  const fail = (cause: string, detail = '') => out.push({ cause, detail });
  const rp = requirementProgress(data, plan);
  if (!rp) return [{ cause: 'no requirement progress', detail: '' }];
  const semesters = buildSemesters(plan.matricYear, plan.durationYears);
  const skip = new Set(rp.unneeded);
  const slots = plan.slots.filter((s) => !skip.has(s.id));
  const units = (xs: readonly { units: number }[]) => xs.reduce((n, x) => n + x.units, 0);

  // Some real courses carry no units (Law's Pro Bono Service); a space always holds some.
  for (const m of plan.modules) if (!Number.isFinite(m.units) || m.units < 0) fail('bad course units (NaN, negative or null)', `${m.code}: ${m.units}`);
  for (const s of plan.slots) if (!Number.isFinite(s.units) || s.units <= 0) fail('bad space units (NaN, zero, negative or null)', `${s.label}: ${s.units}`);
  // A choice group is met by its courses plus the spaces that offer its options.
  const groupMet = (g: { codes: string[]; choose: number; matched: string[] }) =>
    g.matched.length + slots.filter((s) => s.codes.length > 0 && s.codes.every((c) => g.codes.includes(c))).length >= g.choose;

  const target = rp.total.target;
  const b = unitBreakdown(plan, semesters, target, skip);
  if (b.notPlaced > 0) fail('Not covered units', `${b.notPlaced}u`);
  const covered = units(plan.modules) + units(slots);
  // A minor or specialisation fits in the degree's units; a second major or degree may need more.
  if (target !== null && covered > target && !plan.combination?.secondMajors.length && !plan.combination?.secondDegree)
    fail('more units than the degree needs', `${covered}u of ${target}u`);

  for (const u of rp.units) {
    if (u.done + u.planned + u.toPick < u.target) fail(`requirement short: ${u.id}`, `${u.done + u.planned + u.toPick}u of ${u.target}u`);
    // List, count and level rules (an ID/CD list, a cap on a set of courses) checked on the courses the draft placed.
    for (const issue of u.issues) fail(`requirement rule broken: ${u.id}`, issue);
  }
  // Compulsory courses alone needing more units than the requirement they count for: the research disagrees with itself.
  for (const r of rp.degree.requirements) {
    const fixed = plan.modules.filter((m) => r.categories.includes(m.category) && m.programmes.includes('Primary degree') && !m.alternatives.length);
    if (r.units && units(fixed) > r.units) fail(`compulsory courses exceed ${r.id} units`, `${units(fixed)}u of ${r.units}u`);
  }
  for (const g of rp.compulsory) if (!groupMet(g)) fail('compulsory group missing', `${g.name}`);

  for (const p of rp.parts) {
    if (!p.units) continue;
    const mine = slots.filter((s) => s.programme === `${p.kind}: ${p.name}`);
    const have = p.doneUnits + p.plannedUnits + units(mine);
    if (have < p.units) fail(`${p.kind.toLowerCase()} short`, `${p.name}: ${have}u of ${p.units}u`);
    for (const g of p.groups) if (!groupMet(g)) fail(`${p.kind.toLowerCase()} group missing`, `${p.name}: ${g.name}`);
  }

  const codes = plan.modules.map((m) => m.code);
  for (const c of new Set(codes.filter((c, i) => codes.indexOf(c) !== i))) fail('duplicate course', c);

  const unplaced = plan.modules.filter((m) => m.placementNote.startsWith('Could not be placed'));
  for (const m of plan.modules.filter((x) => !unplaced.includes(x))) {
    const tree = courseInfo(data, m.code, plan.matricYear)?.prereqTree as PrereqTree | undefined;
    if (!tree) continue;
    // Only order is judged: a prerequisite the plan does not hold at all (an entry qualification, an elective) is not ours.
    const r = evaluatePrereq(tree, plan, semesters, m.sem);
    // "3 of any PS course" is judged on the plan's lower-level courses; a bigger count needs electives still to pick.
    const count = Number(/(\d+) of: any/.exec(r.missing.join())?.[1] ?? 0);
    if (count > 8) continue;
    const level = (code: string) => Number(/\d/.exec(code)?.[0]);
    const pool = count ? plan.modules.filter((x) => level(x.code) < level(m.code)) : plan.modules;
    const all = evaluatePrereq(tree, { ...plan, modules: pool.map((x) => ({ ...x, sem: semesters[0]!.id })) }, semesters, semesters[1]!.id);
    if (r.status === 'unmet' && all.status !== 'unmet') fail('course before its prerequisites', `${m.code} in ${m.sem}: ${r.missing.join('; ')}`);
  }

  // A course the draft could not fit sits in the last semester for the student to place; it is reported on its own.
  for (const m of unplaced) fail('course the draft could not place', `${m.code}: ${m.placementNote}`);
  const band = loadBand(rp.degree);
  for (const s of semesters) {
    const load = semesterUnits({ ...plan, modules: plan.modules.filter((m) => !unplaced.includes(m)) }, s.id) + units(slots.filter((x) => x.sem === s.id));
    if (load > band.hard) fail('semester over the load limit', `${s.id} ${load}u > ${band.hard}u`);
  }

  const names = allocationCategories(data, { ...plan, modules: [] });
  for (const c of new Set([...plan.modules.map((m) => m.category), ...plan.slots.map((s) => s.category)])) if (!names[c]) fail('category without a display name', c);
  return out;
}

function runAll() {
  const failures = new Map<string, string[]>();
  let plans = 0;
  const record = (label: string, plan: Plan | null) => {
    plans++;
    if (!plan) return void (failures.get('no draft') ?? failures.set('no draft', []).get('no draft')!).push(label);
    for (const f of check(plan)) {
      const list = failures.get(f.cause) ?? failures.set(f.cause, []).get(f.cause)!;
      list.push(`${label}${f.detail ? ` (${f.detail})` : ''}`);
    }
  };
  let i = 0;
  for (const year of COHORTS) {
    const available = degrees.filter((d) => resolveDegree(data, d.id, year));
    const minors = additionalOptions(data, 'minor', year);
    const majors = additionalOptions(data, 'major', year);
    for (const d of available) {
      record(`${d.id} ${year}`, freshPlan(d.id, year));
      // A semester on exchange with a summer internship, a semester-long internship, and a student starting setup in Y2 Sem 1.
      if (year === 2024 || year === 2026) {
        const exchange = { exchangeSems: ['Y3S1'], internships: [{ sem: 'Y2ST', name: 'Summer internship', units: 4 }] };
        record(`${d.id} ${year} exchange`, freshPlan(d.id, year, {}, exchange));
        record(`${d.id} ${year} internship`, freshPlan(d.id, year, {}, { internships: [{ sem: 'Y3S2', name: 'Internship', units: 12 }] }));
        record(`${d.id} ${year} from Y2S1`, freshPlan(d.id, year, {}, { currentSem: 'Y2S1' }));
        // A polytechnic graduate with the 20-unit UE exemption, offered where the degree has that much UE.
        const ue = resolveDegree(data, d.id, year)!
          .requirements.filter((r) => r.categories.includes('UE'))
          .reduce((n, r) => n + (r.units ?? 0), 0);
        if (ue >= 20) record(`${d.id} ${year} poly`, freshPlan(d.id, year, {}, { apc: { ue: true, courses: [] } }));
      }
      const specs = additionalOptions(data, 'specialisation', year, d.id);
      for (const s of specs) record(`${d.id} ${year} +${s.id}`, freshPlan(d.id, year, { specialisations: [s.id] }));
      // Everything at once: a specialisation, a minor and a second major.
      if (year === 2025 || year === 2026) {
        const open = additionalOptions(data, 'minor', year, d.id);
        const minor = open[i++ % open.length]!.id;
        const major = additionalOptions(data, 'major', year, d.id)[i % 40]?.id;
        const combo = { specialisations: specs.slice(0, 1).map((s) => s.id), minors: [minor], secondMajors: major ? [major] : [] };
        record(`${d.id} ${year} +${[...combo.specialisations, minor, ...combo.secondMajors].join(' +')}`, freshPlan(d.id, year, combo));
      }
    }
    // Every minor and second major at least once per cohort, spread over the degrees.
    for (const m of minors) {
      const open = available.filter((x) => additionalOptions(data, 'minor', year, x.id).some((o) => o.id === m.id));
      const d = open[i++ % open.length]!;
      record(`${d.id} ${year} +${m.id}`, freshPlan(d.id, year, { minors: [m.id] }));
    }
    for (const m of majors) {
      const open = available.filter((x) => additionalOptions(data, 'major', year, x.id).some((o) => o.id === m.id));
      const d = open[i++ % open.length]!;
      record(`${d.id} ${year} +${m.id}`, freshPlan(d.id, year, { secondMajors: [m.id] }));
    }
  }
  // Double degrees: a sample across faculties.
  for (const [a, b] of DOUBLE_DEGREES) record(`${a} 2024 +${b}`, freshPlan(a, 2024, { secondDegree: b }));
  return { failures, plans };
}

/**
 * Known gaps, as [cause, plans it affects, why]. Each is a research or feature gap, not a code bug.
 * An entry that no longer matches anything fails the test, so fixed gaps leave the list.
 */
const KNOWN: [cause: RegExp, label: RegExp, why: string][] = [
  // Needs research: compulsory courses add up to more than the requirement they count for.
  [
    /^compulsory courses exceed major/,
    /^music-(audio 2023|voice 202[3456])/,
    'Unit mismatches: the 2023 Audio rows add to 70u under a 68u heading, and NUSMods gives MUA4191 10u (MUA3191 6u in 2024) where the researched Voice list gives 8u (4u).',
  ],
  [/^compulsory courses exceed major/, /^cde-architecture 2024/, 'Architecture 2024 lists 72u of compulsory courses (8u design studios) against a 60u major.'],
  [/^compulsory courses exceed major/, /^cde-industrial-design 202[34]/, 'Industrial Design 2023-24 lists 62u of compulsory courses against a 60u major.'],
  // Missing feature: double-degree programmes have their own totals, durations and waivers; the app plans the second degree's compulsory courses only.
  [/^second degree short/, /./, 'Double-degree totals and waivers are not modelled.'],
  [
    /^course the draft could not place/,
    /^(soc-cs|fass-economics|law-llb|cde-mechanical-engineering|fos-mathematics|biz-accountancy) 2024 \+(biz-bba|fass-economics|soc-cs|law-llb)$|\+(biz-bba|fass-economics|soc-cs|law-llb) \(/,
    'Double degrees run five years; the app keeps the four-year frame.',
  ],
  // Real limits, not bugs: the courses do not fit, and the app says so and leaves them for the student to place.
  [
    /^course the draft could not place/,
    /^music-[a-z-]+ (2024|2026) (exchange|internship)/,
    'These majors fill every semester, and MUA4161 runs only in Sem 2 from 2026/27; a semester away leaves no room.',
  ],
  [/^course the draft could not place/, /^cde-industrial-design 2026 exchange/, 'Its Sem 1 studio sequence leaves no Sem 1 to spare for a Y3 exchange.'],
  [
    /^course the draft could not place/,
    /^(chs-)?fass-global-studies 2026 exchange/,
    'GL2104 needs three courses that each run once a year, so a Y3 Sem 1 exchange moves it to Y4 Sem 1, level with GL4101. Taking SC2101 instead avoids it.',
  ],
  [
    /^course the draft could not place/,
    /^cde-chemical-engineering 2026 internship/,
    'CN2109, CN2110 and CN3106 follow each other and the last two run only in Sem 2, so a Y3 Sem 2 internship moves CN3106 to the last semester, before courses that need it.',
  ],
  // Nursing: every semester is prescribed, and the official table adds up to 121u against a stated 120u.
  [/^compulsory courses exceed major/, /^nursing-bsc(-hons)? /, 'The official Nursing table adds up to 1u more than its stated total; the app tells the student.'],
  [
    /^more units than the degree needs/,
    /^nursing-(bsc|bsc-hons|practice) \d+ (\+minor-|exchange|internship|poly)/,
    'Nursing leaves 0 to 12u of electives, so a minor, an exchange or an internship adds units.',
  ],
  [
    /^course the draft could not place/,
    /^nursing-(bsc|bsc-hons|practice) \d+ (\+|exchange|internship)/,
    'Nursing is full in every semester, so time away or another programme leaves no room.',
  ],
  [/^course the draft could not place/, / \+\S+ \+\S+/, 'A specialisation, a minor and a second major together can need more than eight semesters.'],
];

// the full curriculum audit takes about nine seconds on a GitHub-hosted runner
it('every in-scope degree, cohort and add-on drafts a complete plan', () => {
  const { failures, plans } = runAll();
  const used = new Set<number>();
  const unexpected = new Map<string, string[]>();
  for (const [cause, list] of failures) {
    for (const label of list) {
      const k = KNOWN.findIndex(([c, l]) => c.test(cause) && l.test(label));
      if (k >= 0) used.add(k);
      else unexpected.set(cause, [...(unexpected.get(cause) ?? []), label]);
    }
  }
  // One block per cause, so a broken rule reads as one problem rather than a line per degree.
  const report = [...unexpected].map(([cause, list]) => `${cause}: ${list.length}\n  ${list.slice(0, 10).join('\n  ')}`);
  expect(report, `${plans} plans checked`).toEqual([]);
  expect(KNOWN.filter((_, k) => !used.has(k)).map(([, , why]) => why)).toEqual([]);
  expect(plans).toBeGreaterThan(1500);
}, 30_000);
