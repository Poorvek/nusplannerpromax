import { buildSemesters, newModule, type ResultGrade, type PlanCombination, type PlanModule, type Semester, type Slot } from '@plannerpromax/domain';
import { generatePlan, type DraftModule } from './generate';
import { additionalParts, courseInfo, emptyCombination, requiredCategory, resolveDegree, type ProgrammePart, type ResolvedDegree } from './resolve';
import { generateSlots, type DraftSlot } from './slots';
import type { CurriculumData } from './types';

/** Everything the setup flow collects. */
export interface SetupAnswers {
  matricYear: number;
  degreeId: string;
  combination: PlanCombination;
  currentSem: string;
  exchangeSems: string[];
  internships: { sem: string; name: string; units: number; code?: string }[];
  /** Courses already taken, with their results. `assumed` marks ones filled in from the usual schedule, not entered by the student. `category` is the elective space it filled, if picked for one. */
  history: { code: string; title: string; units: number; sem: string; grade: ResultGrade; assumed?: boolean; category?: string }[];
  /** Preferred options in choice groups. */
  prefer: string[];
  /** Semesters the student picked for courses in the preview. */
  pinned?: Record<string, string>;
  /** Past semesters the student has checked. Assumed courses in other semesters stay marked as guesses in the plan. */
  reviewedSems?: string[];
  /** Courses the student picked for elective spaces during setup. Each fills a space of its category. */
  picks?: { code: string; title: string; units: number; sem: string; category: string; programmes: string[] }[];
}

export interface DraftPlan {
  degree: ResolvedDegree;
  parts: ProgrammePart[];
  semesters: Semester[];
  modules: DraftModule[];
  slots: DraftSlot[];
}

/** The degree, its add-on programmes and every semester of study, long enough for a second degree. */
function draftFrame(data: CurriculumData, a: SetupAnswers): { degree: ResolvedDegree; parts: ProgrammePart[]; semesters: Semester[] } | null {
  const degree = resolveDegree(data, a.degreeId, a.matricYear);
  if (!degree) return null;
  const parts = additionalParts(data, { ...emptyCombination(), ...a.combination }, a.matricYear);
  const second = parts.find((p) => p.type === 'degree');
  const years = Math.max(degree.durationYears, second ? (resolveDegree(data, second.id, a.matricYear)?.durationYears ?? 4) : 1);
  return { degree, parts, semesters: buildSemesters(a.matricYear, years) };
}

/**
 * Courses the degree and add-ons would normally have placed before the current semester: a starting
 * history for students who are not in their first semester. Codes already in `a.history` are left out,
 * and courses the student entered themselves count towards choice groups.
 */
export function assumedHistory(data: CurriculumData, a: SetupAnswers): { code: string; title: string; units: number; sem: string }[] {
  const frame = draftFrame(data, a);
  if (!frame) return [];
  const { degree, parts, semesters } = frame;
  const now = semesters.findIndex((s) => s.id === a.currentSem);
  if (now <= 0) return [];
  const entered = a.history.filter((h) => !h.assumed).map((h) => h.code);
  const modules = generatePlan({
    data,
    degree,
    parts,
    matricYear: a.matricYear,
    semesters,
    currentSem: semesters[0]!.id,
    blockedSems: [],
    existingCodes: entered,
    prefer: a.prefer,
  });
  const has = new Set(a.history.map((h) => h.code));
  return modules
    .filter((m) => m.sem && (m.placement === 'official' || m.placement === 'suggested') && semesters.findIndex((s) => s.id === m.sem) < now && !has.has(m.code))
    .map((m) => ({ code: m.code, title: m.title, units: m.units, sem: m.sem! }));
}

export function buildDraftPlan(data: CurriculumData, a: SetupAnswers): DraftPlan | null {
  const frame = draftFrame(data, a);
  if (!frame) return null;
  const { degree, parts, semesters } = frame;
  const blocked = [...a.exchangeSems, ...a.internships.map((i) => i.sem)];
  const modules = generatePlan({
    data,
    degree,
    parts,
    matricYear: a.matricYear,
    semesters,
    currentSem: a.currentSem,
    blockedSems: blocked,
    existingCodes: [...a.history.map((h) => h.code), ...(a.picks ?? []).map((p) => p.code)],
    prefer: a.prefer,
    pinned: a.pinned,
  });
  const history = a.history.map((h) => ({ code: h.code, units: h.units, sem: h.sem, category: h.category || requiredCategory(data, degree, h.code).category || 'UE' }));
  const picked: DraftModule[] = (a.picks ?? []).map((p) => ({
    code: p.code,
    title: p.title,
    units: p.units,
    sem: p.sem,
    category: p.category,
    placement: 'manual',
    reason: 'You picked this in setup.',
    source: null,
    programmes: p.programmes,
    choice: null,
  }));
  const slots = generateSlots({
    degree,
    parts,
    semesters,
    currentSem: a.currentSem,
    exchangeSems: a.exchangeSems,
    internships: a.internships,
    taken: [...history, ...[...modules, ...picked].map((m) => ({ code: m.code, units: m.units, sem: m.sem, category: m.category }))],
  });
  return { degree, parts, semesters, modules: [...modules, ...picked], slots };
}

/** Turns the setup answers and their draft into plan modules and slots. Unplaced items go to the last semester's tray. */
export function draftToPlanContent(data: CurriculumData, a: SetupAnswers, draft: DraftPlan, newId: () => string): { modules: PlanModule[]; slots: Slot[]; durationYears: number } {
  const lastOpen = [...draft.semesters].reverse().find((s) => s.type !== 3)!.id;
  const lookupYear = (sem: string) => a.matricYear + Math.floor(draft.semesters.findIndex((s) => s.id === sem) / 3);
  const history = a.history.map((h) =>
    newModule({
      id: newId(),
      code: h.code,
      sem: h.sem,
      title: h.title,
      units: h.units,
      category: h.category || requiredCategory(data, draft.degree, h.code).category || 'UE',
      grade: h.grade,
      final: h.grade !== '',
      su: h.grade === 'S' || h.grade === 'U',
      suEligible: h.grade === 'S' || h.grade === 'U',
      grading: h.grade === 'CS' || h.grade === 'CU' ? 'CSU' : 'G',
      ...(h.assumed && !a.reviewedSems?.includes(h.sem) ? { assumed: true } : {}),
    }),
  );
  const generated = draft.modules.map((d) => {
    const info = courseInfo(data, d.code, lookupYear(d.sem ?? lastOpen));
    return newModule({
      id: newId(),
      code: d.code,
      sem: d.sem ?? lastOpen,
      title: d.title,
      units: d.units,
      category: d.category || 'UE',
      suEligible: false,
      placement: d.sem ? (d.placement === 'official' || d.placement === 'manual' ? d.placement : 'suggested') : 'manual',
      placementNote: d.sem ? d.reason : `Could not be placed automatically: ${d.reason}`,
      placementSource: d.source ?? '',
      programmes: d.programmes,
      alternatives: d.choice ? d.choice.options.filter((c) => c !== d.code) : [],
      note: info?.dated ? `Details from AY${info.year} course data.` : '',
    });
  });
  const slots: Slot[] = draft.slots.map((s) => ({
    id: newId(),
    sem: s.sem,
    units: s.units,
    category: s.category,
    label: s.label,
    detail: s.detail,
    programme: s.programme,
    codes: s.codes,
    kind: s.kind,
  }));
  return { modules: [...history, ...generated], slots, durationYears: draft.semesters.length / 3 };
}
