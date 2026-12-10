import type { ExchangeCredit, Plan, PlanModule } from './schema';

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

export interface ExchangeSummary {
  /** Host credits entered across the semester's mapped courses. */
  hostCredits: number;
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
  const rows = plan.modules.filter((m) => m.sem === sem && m.exchange);
  const withCredits = rows.filter((m) => m.hostCredits !== null);
  const hostCredits = withCredits.reduce((n, m) => n + (m.hostCredits ?? 0), 0);
  const plannedUnits = rows.reduce((n, m) => n + m.units, 0);
  const comparedUnits = withCredits.reduce((n, m) => n + m.units, 0);
  const r = rate === undefined ? plan.exchangeCredit?.[sem] : rate;
  // Each course rounds up on its own and the semester total is their sum, as in the NUS SEP calculator.
  const each = withCredits.map((m) => convertCredits(m.hostCredits, r));
  const converted = each.length && each.every(Boolean) ? { raw: each.reduce((n, c) => n + c!.raw, 0), rounded: each.reduce((n, c) => n + c!.rounded, 0) } : null;
  const spaces = plan.slots.filter((s) => s.sem === sem).reduce((n, s) => n + s.units, 0);
  return {
    hostCredits,
    missingCredits: rows.length - withCredits.length,
    converted,
    plannedUnits,
    comparedUnits,
    mismatch: converted !== null && converted.rounded !== comparedUnits,
    approvedUnits: rows.filter((m) => m.mappingStatus === 'approved').reduce((n, m) => n + m.units, 0),
    totalUnits: plannedUnits + spaces,
  };
}

/**
 * Put a course in a semester by hand. Any course can be mapped on exchange, core ones included: going into an
 * exchange semester makes it an exchange mapping, and leaving one makes it an NUS course again.
 */
export function placeCourse(m: PlanModule, sem: string, exchangeSems: readonly string[]): void {
  m.sem = sem;
  m.split = null;
  m.placement = 'manual';
  m.placementNote = '';
  const away = exchangeSems.includes(sem);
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
    m.hostFallback = '';
    m.mappingStatus = '';
    delete m.mappedAs;
  }
}
