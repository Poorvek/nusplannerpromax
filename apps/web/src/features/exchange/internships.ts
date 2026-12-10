import type { Plan, Semester } from '@plannerpromax/domain';
import { newId } from '@/lib/utils';

export interface InternshipPreset {
  label: string;
  name: string;
  code: string;
  units: number;
  hint: string;
}

/**
 * Credit-bearing internships by faculty. Codes and units checked against NUSMods AY2025/26.
 * Science UPIP codes differ by department (CM3312, LSM3312 …), so only the units are filled.
 */
const BY_FACULTY: Record<string, InternshipPreset[]> = {
  soc: [
    { label: 'ATAP', name: 'ATAP', code: 'CP3880', units: 12, hint: 'Advanced Technology Attachment Programme, CP3880, 12 units' },
    { label: 'Internship', name: 'Internship', code: 'CP3200', units: 6, hint: 'Computing internship, CP3200, 6 units' },
  ],
  cde: [
    { label: 'Industrial attachment', name: 'Industrial attachment', code: 'EG3611A', units: 10, hint: 'Industrial Attachment, EG3611A, 10 units' },
    { label: 'Vacation attachment', name: 'Vacation attachment', code: 'EG3612', units: 6, hint: 'Vacation Industrial Attachment, EG3612, 6 units' },
  ],
  biz: [{ label: 'Business internship', name: 'Business internship', code: 'BI3002', units: 8, hint: 'Business Internship II, BI3002, 8 units' }],
  fass: [
    { label: 'FASS internship', name: 'FASS internship', code: 'FAS2551', units: 4, hint: 'FASS Internship, FAS2551, 4 units' },
    { label: 'Extended internship', name: 'FASS extended internship', code: 'FAS2552', units: 8, hint: 'FASS Extended Internship, FAS2552, 8 units' },
  ],
  fos: [{ label: 'UPIP', name: 'UPIP', code: '', units: 12, hint: 'Undergraduate Professional Internship Programme\nCode depends on your department' }],
  music: [{ label: 'Arts internship', name: 'Arts internship', code: 'MUA3260', units: 4, hint: 'Internship in Arts-Related Pathways, MUA3260, 4 units' }],
};
const NOC: InternshipPreset = { label: 'NOC', name: 'NOC', code: '', units: 0, hint: 'NUS Overseas Colleges\nUnits vary by programme' };
const OTHER: InternshipPreset = { label: 'Other', name: '', code: '', units: 0, hint: 'Any other internship' };

/** Which faculty's internships apply, from the degree id. Professional degrees with set clinical years get none. */
function facultyOf(degreeId: string | null | undefined): string | null {
  const id = degreeId ?? '';
  if (/^(chs-)?fass-/.test(id)) return 'fass';
  if (/^(chs-)?fos-/.test(id)) return 'fos';
  return /^(soc|cde|biz|music|law|medicine|dentistry|nursing|scale)-/.exec(id)?.[1] ?? null;
}

/** The internships to offer this student: their faculty's own, then NOC and Other. */
export function internshipPresets(degreeId: string | null | undefined): InternshipPreset[] {
  const faculty = facultyOf(degreeId);
  if (faculty === 'medicine' || faculty === 'dentistry' || faculty === 'law') return [OTHER];
  return [...(faculty ? (BY_FACULTY[faculty] ?? []) : []), NOC, OTHER];
}

/** Every preset, for naming an internship saved under any degree. */
export const INTERNSHIPS: InternshipPreset[] = [...Object.values(BY_FACULTY).flat(), NOC, OTHER];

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
export const periodMode = (sem: Pick<Semester, 'type'>, period: string): PeriodMode | null => periodOptions(sem).find((o) => o.months === period.trim())?.mode ?? null;

/** Units written in an internship's credit text, e.g. "12 units"; 0 when none are given. */
export const creditUnits = (credit: string) => Number(/(\d+(?:\.\d+)?)\s*(?:u\b|units?)/i.exec(credit)?.[1] ?? 0);

/**
 * Keeps one internship space per internship with known units, so its credit shows on the board and counts.
 * Spaces made by setup are reused (matched by semester), and spaces for removed internships go.
 */
export function syncInternshipSlots(d: Plan): void {
  const keep = new Set<string>();
  for (const i of d.internships) {
    const units = creditUnits(i.credit);
    if (units <= 0) continue;
    let slot = d.slots.find((x) => x.kind === 'internship' && x.sem === i.sem && !keep.has(x.id));
    if (!slot) {
      slot = {
        id: newId(),
        sem: i.sem,
        units,
        category: 'UE',
        label: i.name || 'Internship',
        detail: 'Internship credit.',
        programme: 'Primary degree',
        codes: [],
        kind: 'internship',
      };
      d.slots.push(slot);
    }
    slot.units = units;
    slot.label = i.name || 'Internship';
    keep.add(slot.id);
  }
  d.slots = d.slots.filter((x) => x.kind !== 'internship' || keep.has(x.id));
}

/** True when an internship with known units has no credit space yet (plans from before spaces were kept in sync). */
export const internshipSlotsMissing = (plan: Plan) =>
  plan.internships.some((i) => creditUnits(i.credit) > 0 && !plan.slots.some((x) => x.kind === 'internship' && x.sem === i.sem));
