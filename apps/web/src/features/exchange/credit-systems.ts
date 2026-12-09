import type { ExchangeCredit, Plan } from '@plannerpromax/domain';
import { UNIVERSITIES } from '@/data/universities';
import data from '../../../../../config/credit-systems.json';
import { findSep, sepCredit, sepFacultyOf } from './sep';

export interface CreditSystem {
  id: string;
  label: string;
  /** Typical full-semester host load, or null when there is no reasonable typical figure. */
  hostCredits: number | null;
  /** NUS units that load usually counts as (20u, a normal semester), or null. */
  nusUnits: number | null;
  note: string;
  countries: string[];
}

export const CREDIT_SYSTEMS: readonly CreditSystem[] = data.systems;

export const systemById = (id: string): CreditSystem => CREDIT_SYSTEMS.find((s) => s.id === id) ?? CREDIT_SYSTEMS.find((s) => s.id === 'Other')!;

/** The typical rate for a system, with 0 meaning none so the student has to enter one. */
export const typicalCredit = (id: string): ExchangeCredit => {
  const s = systemById(id);
  return { system: s.id, hostCredits: s.hostCredits ?? 0, nusUnits: s.nusUnits ?? 0 };
};

// Per-course values saved before the semester-wide setting existed.
const LEGACY: Record<string, string> = { ECTS: 'ECTS', 'US credits': 'US', 'UK credits': 'UK' };

/** Best guess at the host's credit system: from the university's country when it is a known one, else ECTS. */
export function guessSystem(university: string): string {
  const country = UNIVERSITIES.find(([name]) => name.toLowerCase() === university.trim().toLowerCase())?.[1];
  if (!country) return 'ECTS';
  return CREDIT_SYSTEMS.find((s) => s.countries.includes(country))?.id ?? 'Other';
}

/** The semester's rate: what the student saved, otherwise a typical one guessed from earlier entries or the host university. */
export function creditFor(plan: Plan, sem: string): ExchangeCredit & { saved: boolean } {
  const saved = plan.exchangeCredit?.[sem];
  // A host from the NUS SEP calculator brings its own rate, unless the student set one themselves.
  // A saved rate that is still the untouched typical guess for its system counts as not set.
  const sep = findSep(plan.exchangeHosts[sem] ?? '', sepFacultyOf(plan));
  const typical = saved && typicalCredit(saved.system);
  const untouched = !!saved && saved.system !== 'SEP' && !!typical && typical.hostCredits === saved.hostCredits && typical.nusUnits === saved.nusUnits;
  if (sep && (!saved || untouched)) return { ...sepCredit(sep), saved: false };
  if (saved) return { ...saved, saved: true };
  const legacy = plan.modules.find((m) => m.sem === sem && m.exchange && LEGACY[m.hostCreditSystem])?.hostCreditSystem;
  return { ...typicalCredit(legacy ? LEGACY[legacy]! : guessSystem(plan.exchangeHosts[sem] ?? '')), saved: false };
}
