import type { ExchangeCredit, Plan } from './schema';

/** A conversion rate: `hostCredits` host credits = `nusUnits` NUS units. */
export type CreditRate = Pick<ExchangeCredit, 'hostCredits' | 'nusUnits'>;

/** Rounds to the nearest half unit, for display. */
export const roundHalf = (n: number): number => Math.round(n * 2) / 2;

/**
 * Host credits in NUS units at the given rate. `raw` is exact; `rounded` is to the nearest 0.5u for display.
 * Null when there are no host credits or no usable rate yet.
 */
export function convertCredits(hostCredits: number | null | undefined, rate: CreditRate | null | undefined): { raw: number; rounded: number } | null {
  if (hostCredits === null || hostCredits === undefined || !rate || !(rate.hostCredits > 0) || !(rate.nusUnits > 0)) return null;
  const raw = (hostCredits * rate.nusUnits) / rate.hostCredits;
  return { raw, rounded: roundHalf(raw) };
}

export interface ExchangeSummary {
  /** Host credits entered across the semester's mapped courses. */
  hostCredits: number;
  /** Mapped courses with no host credits entered yet. */
  missingCredits: number;
  /** Host credits converted at the rate, or null without a rate or any host credits. */
  converted: { raw: number; rounded: number } | null;
  /** NUS units of the mapped courses. */
  plannedUnits: number;
  /** NUS units of the mapped courses that have host credits, which is what `converted` is compared with. */
  comparedUnits: number;
  /** Converted host credits and NUS units differ by more than 1u. */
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
  const converted = withCredits.length ? convertCredits(hostCredits, rate === undefined ? plan.exchangeCredit?.[sem] : rate) : null;
  const spaces = plan.slots.filter((s) => s.sem === sem).reduce((n, s) => n + s.units, 0);
  return {
    hostCredits,
    missingCredits: rows.length - withCredits.length,
    converted,
    plannedUnits,
    comparedUnits,
    mismatch: converted !== null && Math.abs(converted.raw - comparedUnits) > 1,
    approvedUnits: rows.filter((m) => m.mappingStatus === 'approved').reduce((n, m) => n + m.units, 0),
    totalUnits: plannedUnits + spaces,
  };
}
