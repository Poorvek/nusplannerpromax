import { BEFORE_NUS, buildSemesters, newModule, type ResultGrade, type PlanCombination, type PlanModule, type Semester, type Slot } from '@plannerpromax/domain';
import { generatePlan, type DraftModule } from './generate';
import { additionalParts, courseInfo, emptyCombination, requiredCategory, resolveDegree, type ProgrammePart, type ResolvedDegree } from './resolve';
import { categoriesInOrder } from './allocation';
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
  /** csu and su come from NUSMods: a CS/CU-only course, and whether a graded course allows S/U. */
  history: {
    code: string;
    title: string;
    units: number;
    sem: string;
    grade: ResultGrade;
    assumed?: boolean;
    category?: string;
    csu?: boolean;
    su?: boolean;
    taken?: 'exchange' | 'winter';
  }[];
  /** Preferred options in choice groups. */
  prefer: string[];
  /** Semesters the student picked for courses in the preview. */
  pinned?: Record<string, string>;
  /** Past semesters the student has checked. Assumed courses in other semesters stay marked as guesses in the plan. */
  reviewedSems?: string[];
  /** Polytechnic advanced placement credits: the 20-unit UE exemption, and course exemptions for the diploma. */
  apc?: { ue: boolean; courses: { code: string; title: string; units: number }[] };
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
export function assumedHistory(data: CurriculumData, a: SetupAnswers): { code: string; title: string; units: number; sem: string; options?: string[]; group?: string }[] {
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
    .map((m) => ({ code: m.code, title: m.title, units: m.units, sem: m.sem!, ...(m.choice ? { options: m.choice.options, group: m.choice.group } : {}) }));
}

/** The 20-unit UE block's code. */
export const APC_UE_CODE = 'APC-UE';

/** Advanced placement credits as courses taken before NUS. */
export function apcCourses(a: SetupAnswers): { code: string; title: string; units: number; sem: string; category?: string }[] {
  if (!a.apc) return [];
  return [
    ...(a.apc.ue ? [{ code: APC_UE_CODE, title: 'Advanced placement credits (polytechnic)', units: 20, sem: BEFORE_NUS, category: 'UE' }] : []),
    ...a.apc.courses.map((c) => ({ ...c, sem: BEFORE_NUS })),
  ];
}

/**
 * A course chosen from a list of options is suggested, not planned: the student adds it with one tap or picks another.
 * One that another programme also needs stays planned, since most of the first list's options would not count for both.
 */
export function splitChoices(a: Pick<SetupAnswers, 'prefer' | 'pinned'>, modules: readonly DraftModule[]): { planned: DraftModule[]; choices: DraftSlot[] } {
  const open = (m: DraftModule) => m.choice && m.placement !== 'manual' && !a.prefer.includes(m.code) && !a.pinned?.[m.code] && new Set(m.programmes).size < 2;
  const choices: DraftSlot[] = modules.filter(open).map((m) => ({
    sem: m.sem,
    units: m.units,
    category: m.category,
    label: m.choice!.group,
    detail: `Any of these ${m.choice!.options.length} courses counts.`,
    programme: m.programmes[0] ?? '',
    codes: m.choice!.options,
    kind: 'elective',
    suggest: { code: m.code, title: m.title, units: m.units },
  }));
  return { planned: modules.filter((m) => !open(m)), choices };
}

/** Choice spaces as the courses they suggest, for counting what a draft already holds. */
export function asTaken(choices: readonly DraftSlot[]) {
  return choices.map((c) => ({ code: c.suggest!.code, units: c.units, sem: c.sem, category: c.category, open: true }));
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
    existingCodes: [...a.history.map((h) => h.code), ...(a.picks ?? []).map((p) => p.code), ...apcCourses(a).map((c) => c.code)],
    prefer: a.prefer,
    pinned: a.pinned,
  });
  const taken = [...apcCourses(a), ...a.history];
  const takenCategories = categoriesInOrder(data, degree, taken);
  const history = taken.map((h, i) => ({ code: h.code, units: h.units, sem: h.sem, category: takenCategories[i]! }));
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
  const { planned, choices } = splitChoices(a, modules);
  const slots = generateSlots({
    degree,
    parts,
    semesters,
    currentSem: a.currentSem,
    exchangeSems: a.exchangeSems,
    internships: a.internships,
    taken: [...history, ...[...planned, ...picked].map((m) => ({ code: m.code, units: m.units, sem: m.sem, category: m.category })), ...asTaken(choices)],
  });
  return { degree, parts, semesters, modules: [...planned, ...picked], slots: [...choices, ...slots] };
}

/** Turns the setup answers and their draft into plan modules and slots. Unplaced items go to the last semester's tray. */
export function draftToPlanContent(data: CurriculumData, a: SetupAnswers, draft: DraftPlan, newId: () => string): { modules: PlanModule[]; slots: Slot[]; durationYears: number } {
  const lastOpen = [...draft.semesters].reverse().find((s) => s.type !== 3)!.id;
  const lookupYear = (sem: string) => a.matricYear + Math.floor(draft.semesters.findIndex((s) => s.id === sem) / 3);
  const historyCategories = categoriesInOrder(data, draft.degree, a.history);
  const history = a.history.map((h, i) =>
    newModule({
      id: newId(),
      code: h.code,
      sem: h.sem,
      title: h.title,
      units: h.units,
      category: historyCategories[i]!,
      grade: h.grade,
      final: h.grade !== '',
      su: h.grade === 'S' || h.grade === 'U',
      suEligible: h.grade === 'S' || h.grade === 'U' || (!h.csu && h.su === true),
      grading: h.taken ? 'EXCH' : h.grade === 'CS' || h.grade === 'CU' || (h.csu && h.grade === '') ? 'CSU' : 'G',
      ...(h.taken ? { exchange: true, mappingStatus: 'draft' as const, ...(h.taken === 'winter' ? { winter: true } : {}) } : {}),
      ...(h.assumed && !a.reviewedSems?.includes(h.sem) ? { assumed: true } : {}),
    }),
  );
  const apc = apcCourses(a).map((c) =>
    newModule({
      id: newId(),
      code: c.code,
      sem: c.sem,
      title: c.title,
      units: c.units,
      category: c.category || requiredCategory(data, draft.degree, c.code).category || 'UE',
      grading: 'CSU',
      grade: 'CS',
      final: true,
      suEligible: false,
      note: 'Exempted with your polytechnic diploma (advanced placement credit).',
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
    ...(s.suggest ? { suggest: s.suggest } : {}),
  }));
  return { modules: [...apc, ...history, ...generated], slots, durationYears: draft.semesters.length / 3 };
}
