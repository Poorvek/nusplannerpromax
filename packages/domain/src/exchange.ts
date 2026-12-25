import type { ExchangeCredit, HostOption, Plan, PlanModule } from './schema';
import { BEFORE_NUS, parseSemesterId, semesterId } from './semesters';
import { isRejected } from './units';

/** A conversion rate: `hostCredits` host credits = `nusUnits` NUS units. */
export type CreditRate = Pick<ExchangeCredit, 'hostCredits' | 'nusUnits'>;

/** Rounds up to a whole unit, as the NUS SEP Credit Transfer Calculator does (CEILING). The tolerance keeps 4.0000001 at 4. */
export const roundUpUnits = (n: number): number => Math.ceil(n - 1e-9);

/**
 * One course's host credits in NUS units at the given rate. `raw` is exact; `rounded` is rounded up to a whole unit,
 * matching the NUS SEP calculator: units = credits x 20 / the host's regular semester workload, rounded up.
 * Null when there are no host credits or no usable rate yet.
 */
export function convertCredits(hostCredits: number | null | undefined, rate: CreditRate | null | undefined): { raw: number; rounded: number } | null {
  if (hostCredits === null || hostCredits === undefined || !rate || !(rate.hostCredits > 0) || !(rate.nusUnits > 0)) return null;
  const raw = (hostCredits * rate.nusUnits) / rate.hostCredits;
  return { raw, rounded: roundUpUnits(raw) };
}

type HostSide = Pick<HostOption, 'hostCourse' | 'hostCredits' | 'hostExtras'>;

/** Every host course behind one NUS course, the first one first. */
export const hostCourses = (m: HostSide): { name: string; credits: number | null }[] => [{ name: m.hostCourse, credits: m.hostCredits }, ...(m.hostExtras ?? [])];

export const hostNames = (m: HostSide): string =>
  hostCourses(m)
    .map((c) => c.name.trim())
    .filter(Boolean)
    .join(' + ');

/** The credits entered across one NUS course's host courses, or null when none are. */
export function totalHostCredits(m: HostSide): number | null {
  const entered = hostCourses(m).flatMap((c) => (c.credits === null ? [] : [c.credits]));
  return entered.length ? entered.reduce((a, b) => a + b, 0) : null;
}

/**
 * Each mapping's host credits towards a semester total. A host course that several NUS courses name counts once, on the
 * first of them, at the first credits entered for it.
 */
function countedCredits(rows: PlanModule[]): { each: { m: PlanModule; credits: number | null }[]; shared: string[] } {
  const key = (name: string) => name.trim().toLowerCase();
  const first = new Map<string, number>();
  const spelled = new Map<string, string>();
  for (const c of rows.flatMap(hostCourses)) {
    const k = key(c.name);
    if (!k) continue;
    if (!spelled.has(k)) spelled.set(k, c.name.trim());
    if (c.credits !== null && !first.has(k)) first.set(k, c.credits);
  }
  const counted = new Set<string>();
  const shared = new Set<string>();
  const each = rows.map((m) => {
    let sum: number | null = null;
    const mine: string[] = [];
    for (const c of hostCourses(m)) {
      const k = key(c.name);
      if (counted.has(k)) {
        shared.add(spelled.get(k)!);
        sum ??= 0;
        continue;
      }
      const credits = c.credits ?? first.get(k) ?? null;
      if (credits === null) continue;
      sum = (sum ?? 0) + credits;
      if (k) mine.push(k);
    }
    for (const k of mine) counted.add(k);
    return { m, credits: sum };
  });
  return { each, shared: [...shared] };
}

export interface ExchangeSummary {
  /** Host credits entered across the semester's mapped courses. */
  hostCredits: number;
  /** Host courses named by several NUS courses, whose credits are counted once. */
  shared: string[];
  /** Mapped courses with no host credits entered yet. */
  missingCredits: number;
  /** Host credits converted at the rate, course by course (each rounded up), or null without a rate or any host credits. */
  converted: { raw: number; rounded: number } | null;
  /** NUS units of the mapped courses. */
  plannedUnits: number;
  /** NUS units of the mapped courses that have host credits, which is what `converted` is compared with. */
  comparedUnits: number;
  /** The converted units differ from the NUS units given to those courses. */
  mismatch: boolean;
  approvedUnits: number;
  /** Mapped courses plus exchange spaces still to map. */
  totalUnits: number;
}

/**
 * Credit totals for one exchange semester. Uses the semester's saved rate unless `rate` is given
 * (for example a typical rate the student has not changed yet).
 */
export function semesterExchangeSummary(plan: Plan, sem: string, rate?: CreditRate | null): ExchangeSummary {
  // A rejected mapping brings no credit.
  const rows = plan.modules.filter((m) => m.sem === sem && m.exchange && !isRejected(m));
  const counted = countedCredits(rows);
  const withCredits = counted.each.filter((x) => x.credits !== null);
  const hostCredits = withCredits.reduce((n, x) => n + x.credits!, 0);
  const plannedUnits = rows.reduce((n, m) => n + m.units, 0);
  const comparedUnits = withCredits.reduce((n, x) => n + x.m.units, 0);
  const r = rate === undefined ? plan.exchangeCredit?.[sem] : rate;
  // Each course rounds up on its own and the semester total is their sum, as in the NUS SEP calculator.
  const each = withCredits.map((x) => convertCredits(x.credits, r));
  const converted = each.length && each.every(Boolean) ? { raw: each.reduce((n, c) => n + c!.raw, 0), rounded: each.reduce((n, c) => n + c!.rounded, 0) } : null;
  const spaces = plan.slots.filter((s) => s.sem === sem).reduce((n, s) => n + s.units, 0);
  return {
    hostCredits,
    shared: counted.shared,
    missingCredits: rows.length - withCredits.length,
    converted,
    plannedUnits,
    comparedUnits,
    mismatch: converted !== null && converted.rounded !== comparedUnits,
    approvedUnits: rows.filter((m) => m.mappingStatus === 'approved').reduce((n, m) => n + m.units, 0),
    totalUnits: plannedUnits + spaces,
  };
}

/** Credit from before NUS: the course is exempted, so it earns its units with no grade point and sits before the first semester. */
export function exemptCourse(m: PlanModule): void {
  setTaken(m, 'nus');
  Object.assign(m, { sem: BEFORE_NUS, split: null, grading: 'CSU', grade: 'EXE', final: true, su: false, predicted: '', placement: 'manual', placementNote: '' });
  delete m.assumed;
}

/**
 * Put a course in a semester by hand. Any course can be mapped on exchange, core ones included: going into an
 * exchange semester makes it an exchange mapping, and leaving one makes it an NUS course again.
 */
export function placeCourse(m: PlanModule, sem: string, exchangeSems: readonly string[], hosts: Plan['exchangeHosts'] = {}): void {
  const from = m.exchange ? m.sem : null;
  if (sem === BEFORE_NUS) return exemptCourse(m);
  if (m.sem === BEFORE_NUS) Object.assign(m, { grading: 'G', grade: '', final: false });
  m.sem = sem;
  m.split = null;
  m.placement = 'manual';
  m.placementNote = '';
  // A winter course moved to another regular semester is still a winter course.
  setTaken(m, exchangeSems.includes(sem) ? 'exchange' : m.winter && parseSemesterId(sem)?.type !== 3 ? 'winter' : 'nus');
  if (from) rehost(m, hosts[from], hosts[sem]);
}

/** Where a course is taken: at NUS, on an exchange that fills its semester or special term, or in the December break. */
export type Taken = 'nus' | 'exchange' | 'winter';
export const takenOf = (m: PlanModule): Taken => (!m.exchange ? 'nus' : m.winter ? 'winter' : 'exchange');

/** Makes a course an exchange mapping, or an NUS course again. */
function setTaken(m: PlanModule, taken: Taken): void {
  const away = taken !== 'nus';
  if (taken === 'winter') m.winter = true;
  else delete m.winter;
  if (away && !m.exchange) {
    m.exchange = true;
    m.grading = 'EXCH';
    m.su = false;
    m.predicted = '';
    if (m.grade !== 'CS' && m.grade !== 'CU') {
      m.grade = '';
      m.final = false;
    }
    if (!m.mappingStatus) m.mappingStatus = 'draft';
  } else if (!away && m.exchange) {
    m.exchange = false;
    m.grading = 'G';
    if (m.grade === 'CS' || m.grade === 'CU') {
      m.grade = '';
      m.final = false;
    }
    m.hostCourse = '';
    m.hostCredits = null;
    m.hostCreditSystem = '';
    delete m.hostExtras;
    m.hostFallback = '';
    m.mappingStatus = '';
    delete m.mappedAs;
    delete m.hostOptions;
  }
}

/**
 * Swaps a mapping's host side from one university to another. The NUS course stays; what was entered for the
 * first university is kept, and comes back when the student returns to it. A finished course is left as it is.
 */
function switchHost(m: PlanModule, from: string, to: string): void {
  if (m.final || from === to) return;
  const { hostCourse, hostCredits, hostExtras, hostFallback, mappingStatus, units } = m;
  const entered = hostCourse || hostCredits !== null || hostExtras || hostFallback || !['', 'draft'].includes(mappingStatus);
  // Details typed before any university was chosen belong to the first one chosen.
  if (!from && entered) return;
  const kept: Record<string, HostOption> = { ...m.hostOptions };
  if (entered) kept[from] = { hostCourse, hostCredits, hostFallback, mappingStatus, units, ...(hostExtras ? { hostExtras } : {}) };
  delete m.hostExtras;
  Object.assign(m, { hostCourse: '', hostCredits: null, hostFallback: '', mappingStatus: 'draft' }, kept[to]);
  delete kept[to];
  if (Object.keys(kept).length) m.hostOptions = kept;
  else delete m.hostOptions;
}

/** A mapping moved to another exchange starts afresh there when that one is at a different university. */
function rehost(m: PlanModule, from: string | undefined, to: string | undefined): void {
  if (m.exchange && to) switchHost(m, from ?? '', to);
}

/** Chooses the university an exchange is mapped for ('' for none). Each university keeps its own mappings and conversion rate. */
export function chooseHost(plan: Plan, sem: string, name: string): void {
  const from = plan.exchangeHosts[sem] ?? '';
  if (from === name) return;
  for (const m of plan.modules) if (m.exchange && m.sem === sem) switchHost(m, from, name);
  const rate = plan.exchangeCredit[sem];
  if (from && rate) (plan.exchangeRates ??= {})[from] = rate;
  const next = plan.exchangeRates?.[name];
  if (next) plan.exchangeCredit[sem] = next;
  else if (from) delete plan.exchangeCredit[sem];
  plan.exchangeHosts[sem] = name;
}

/** A mapping as it stands at one university: the chosen one's is on the course itself. */
export const mappingAt = (plan: Plan, m: PlanModule, university: string): HostOption | null =>
  (plan.exchangeHosts[m.sem] ?? '') === university ? m : (m.hostOptions?.[university] ?? null);

/** Tries the backup host course after a rejection. Its credits and approval are its own, so both start again. */
export function switchToBackup(m: PlanModule): void {
  if (!m.hostFallback) return;
  delete m.hostExtras;
  Object.assign(m, { hostCourse: m.hostFallback, hostFallback: '', hostCredits: null, mappingStatus: 'draft' });
}

/** The semester a year's winter exchange is kept in: Semester 1, before the break, or Semester 2 when the first is itself on exchange. */
export const winterSem = (year: number, exchangeSems: readonly string[]): string =>
  [semesterId(year, 1), semesterId(year, 2)].find((s) => !exchangeSems.includes(s)) ?? semesterId(year, 1);

/** Makes a semester or special term an exchange one. A winter exchange kept there moves aside with its university, so the two stay apart. */
export function addExchangeSem(plan: Plan, sem: string): void {
  if (plan.exchangeSems.includes(sem)) return;
  plan.exchangeSems = [...plan.exchangeSems, sem].sort();
  const winter = plan.modules.filter((m) => m.winter && m.sem === sem);
  const to = winterSem(parseSemesterId(sem)?.year ?? 1, plan.exchangeSems);
  if (!winter.length || plan.exchangeSems.includes(to)) return;
  for (const m of winter) m.sem = to;
  for (const kept of [plan.exchangeHosts, plan.exchangeCredit, plan.exchangeShortlist] as (Record<string, unknown> | undefined)[]) {
    if (!kept || !(sem in kept)) continue;
    kept[to] = kept[sem];
    delete kept[sem];
  }
}

/**
 * Records where a course is taken, moving it to `sem` when given. A semester or summer exchange makes its semester an
 * exchange semester, special terms and past ones included. A winter one doesn't: the semesters around it are spent at
 * NUS. When the last exchange course leaves a semester and nothing else there says exchange, it stops being one.
 */
export function recordTaken(plan: Plan, m: PlanModule, taken: Taken, sem = m.sem): void {
  const from = m.sem;
  const before = takenOf(m);
  if (sem !== from) Object.assign(m, { sem, split: null, placement: 'manual', placementNote: '' });
  setTaken(m, taken);
  if (before !== 'nus' && taken !== 'nus') rehost(m, plan.exchangeHosts[from], plan.exchangeHosts[sem]);
  if (taken === 'exchange') addExchangeSem(plan, sem);
  if (before === 'exchange' && (taken !== 'exchange' || sem !== from) && !plan.exchangeHosts[from]) {
    const kept = plan.modules.some((x) => x.sem === from && takenOf(x) === 'exchange') || plan.slots.some((x) => x.sem === from && x.kind === 'exchange');
    if (!kept) plan.exchangeSems = plan.exchangeSems.filter((x) => x !== from);
  }
}
