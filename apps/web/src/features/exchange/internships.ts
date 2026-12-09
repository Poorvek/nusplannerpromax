import type { Semester } from '@plannerpromax/domain';

/**
 * Common internships. Same entries as INTERNSHIPS in setup/steps.tsx (not exported there, so copied).
 * Codes and units are filled in only where config/course-catalogue.json confirms them: ATAP is CP3880, 12 units.
 * SIP and NOC have no verified code or units in the repo, so only the name is filled.
 */
export const INTERNSHIPS = [
  { label: 'ATAP', name: 'ATAP', code: 'CP3880', units: 12, hint: 'Advanced Technology Attachment Programme, CP3880, 12 units' },
  { label: 'SIP', name: 'SIP', code: '', units: 0, hint: 'Student Internship Programme. Units vary by faculty.' },
  { label: 'NOC', name: 'NOC', code: '', units: 0, hint: 'NUS Overseas Colleges. Units vary by programme.' },
  { label: 'Other', name: '', code: '', units: 0, hint: 'Any other internship' },
] as const;

/** Which preset an internship name belongs to; anything else is "Other". */
export const internshipKind = (name: string) => INTERNSHIPS.find((p) => p.name && p.name === name)?.label ?? 'Other';

/** NUS course codes: 2 to 4 letters, 4 digits, optional suffix letters. For example CP3880 or IS4010R. */
export const COURSE_CODE = /^[A-Z]{2,4}\d{4}[A-Z]{0,2}$/;

const MONTHS = { 1: 'Aug to Dec', 2: 'Jan to May', 3: 'May to Jul' } as const;

export type PeriodMode = 'sem' | 'extended';

/** The term lengths on offer for a semester, with the months each one covers (Sem 1 Aug-Dec, Sem 2 Jan-May, special term May-Jul). */
export function periodOptions(sem: Pick<Semester, 'type'>): { mode: PeriodMode; label: string; months: string }[] {
  if (sem.type === 1) {
    return [
      { mode: 'sem', label: 'Sem only', months: MONTHS[1] },
      { mode: 'extended', label: 'Special term + Sem', months: 'May to Dec' },
    ];
  }
  if (sem.type === 2) {
    return [
      { mode: 'sem', label: 'Sem only', months: MONTHS[2] },
      { mode: 'extended', label: 'Sem + special term', months: 'Jan to Jul' },
    ];
  }
  return [{ mode: 'sem', label: 'Special term', months: MONTHS[3] }];
}

/** The stored period text for a semester and mode, for example "May to Dec". */
export const periodFor = (sem: Pick<Semester, 'type'>, mode: PeriodMode) => (periodOptions(sem).find((o) => o.mode === mode) ?? periodOptions(sem)[0]!).months;

/** Which mode a stored period text is, or null when it is empty or free text (older data or "Other"). */
export const periodMode = (sem: Pick<Semester, 'type'>, period: string): PeriodMode | null =>
  periodOptions(sem).find((o) => o.months === period.trim())?.mode ?? null;
