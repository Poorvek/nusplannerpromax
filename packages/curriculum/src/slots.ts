import type { Semester } from '@plannerpromax/domain';
import { loadBand, type DraftModule } from './generate';
import { majorElectiveCategory } from './allocation';
import { industryCategory, type ProgrammePart, type ResolvedDegree } from './resolve';

/**
 * Elective and basket spaces that complete a drafted plan, so the board shows the real load from day one.
 * Each slot is a promise of units in a category; the student fills it with a real module later.
 */
export interface DraftSlot {
  sem: string | null;
  units: number;
  category: string;
  label: string;
  detail: string;
  programme: string;
  codes: string[];
  kind: 'elective' | 'basket' | 'exchange' | 'internship';
  /** The usual course for this space, added with one tap. */
  suggest?: { code: string; title: string; units: number };
}

export interface SlotInput {
  degree: ResolvedDegree;
  parts: ProgrammePart[];
  semesters: readonly Semester[];
  currentSem: string;
  exchangeSems: readonly string[];
  /** Internship semesters; a positive `units` reserves that many credit units in the semester. */
  internships: readonly { sem: string; units: number; name: string }[];
  /** What is already in the plan or the draft: history plus drafted compulsory courses. `open` marks a suggestion from a choice the student may swap. */
  taken: readonly { category: string; units: number; sem: string | null; code: string; open?: boolean }[];
}

/** Target load for a semester when spreading electives: the middle of the usual 18 to 23 band. */
export const TARGET_LOAD = 20;
/** Credit an exchange semester usually transfers back. */
export const EXCHANGE_UNITS = 20;
const SLOT = 4;

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };

const NUM = '(\\d+|one|two|three|four|five|six|seven|eight)';
const num = (s: string) => NUMBER_WORDS[s.toLowerCase()] ?? Number(s);

/**
 * "Choose two distinct subjects" gives 2, "5 courses (20 units) from the list" gives 5, "20 units from the list" gives 5 (4 units a course).
 * Returns null when the basket text gives no count, and for caps ("At most 8 units") or alternatives ("Either 5 courses, or 3...").
 */
export function basketCount(detail: string | undefined): number | null {
  const text = (detail ?? '').trim();
  const units = new RegExp(`^(?:choose\\s*)?(?:pass\\s+)?(?:any\\s+|at least\\s*)?(\\d+)\\s*units?\\b(?=\\s*(?:from|:))`, 'i').exec(text);
  if (units) return Math.ceil(Number(units[1]) / SLOT);
  const verb = new RegExp(`\\b(?:choose|select|take|complete)\\s*(?:any\\s+|at least\\s*)?${NUM}\\b(\\s*units?\\b)?([^.;]*)`, 'i').exec(text);
  // "Complete 12 units (3 courses)" is 3 courses; a total "overall" says nothing about this list.
  if (verb?.[2]) return /\boverall\b/i.test(verb[3]!) ? null : Math.ceil(num(verb[1]!) / SLOT);
  if (verb) return num(verb[1]!);
  const courses = new RegExp(`^(?:pass\\s+)?(?:any\\s+|at least\\s+)?${NUM}\\s+(?:more\\s+|additional\\s+)?(?:courses?|modules?)\\b`, 'i').exec(text);
  return courses ? num(courses[1]!) : null;
}

function chunks(units: number): number[] {
  const out: number[] = [];
  let left = Math.round(units);
  while (left > 0) {
    out.push(Math.min(SLOT, left));
    left -= SLOT;
  }
  return out;
}

const level = (code: string) => Number(/\d/.exec(code)?.[0] ?? '1');

export function generateSlots(input: SlotInput): DraftSlot[] {
  const { degree, parts, semesters, currentSem, exchangeSems, internships, taken } = input;
  const current = semesters.find((s) => s.id === currentSem)!;
  const band = loadBand(degree);
  const electiveCategory = degree.categories.UE ? 'UE' : (degree.requirements.at(-1)?.categories[0] ?? 'UE');
  const slots: DraftSlot[] = [];
  const unitsIn = (cats: readonly string[]) =>
    taken.filter((t) => cats.includes(t.category)).reduce((n, t) => n + t.units, 0) + slots.filter((s) => cats.includes(s.category)).reduce((n, s) => n + s.units, 0);

  // Internship credit first: it sits in its own semester.
  for (const i of internships) {
    if (i.units > 0) {
      slots.push({
        sem: i.sem,
        units: i.units,
        category: industryCategory(degree) ?? electiveCategory,
        label: i.name || 'Internship',
        detail: 'Internship credit.',
        programme: 'Primary degree',
        codes: [],
        kind: 'internship',
      });
    }
  }

  // Minors and second majors: basket picks, then their remaining units.
  for (const p of parts) {
    if (p.type === 'degree') continue;
    const programme = `${p.kind}: ${p.name}`;
    // A specialisation inside the major fills its elective spaces; one on top of the major uses unrestricted electives.
    const codes = [...new Set(p.baskets.flatMap((b) => b.codes ?? []))];
    const inMajor = p.type === 'specialisation' && p.countsIn !== 'ue' && codes.length > 0 ? majorElectiveCategory(degree, codes[0]!) : null;
    const category = inMajor && codes.every((c) => majorElectiveCategory(degree, c) === inMajor) ? inMajor : electiveCategory;
    // Courses already in the plan from the programme's lists count towards it, as the requirements page counts them.
    // A suggestion for another requirement's choice does not: the student may pick a different option there.
    const required = new Set(p.required.flatMap((r) => r.codes));
    const requiredUnits = taken.filter((t) => required.has(t.code) || (!t.open && codes.includes(t.code))).reduce((n, t) => n + t.units, 0);
    let left = Math.max(0, (p.units ?? 0) - requiredUnits);
    for (const b of p.baskets) {
      const count = basketCount(b.detail);
      if (!count) continue;
      for (let i = 0; i < count && left > 0; i++) {
        slots.push({ sem: null, units: SLOT, category, label: `${p.name}: ${b.name}`, detail: b.detail ?? '', programme, codes: b.codes ?? [], kind: 'basket' });
        left -= SLOT;
      }
    }
    const anyBasket = codes;
    for (const u of chunks(left)) {
      slots.push({
        sem: null,
        units: u,
        category,
        label: `${p.name} course`,
        detail: anyBasket.length ? 'Any course from this programme’s baskets.' : 'Check the programme’s course list on its official page.',
        programme,
        codes: anyBasket,
        kind: 'basket',
      });
    }
  }

  // Degree unit targets not yet covered by compulsory courses, history or the slots above.
  // Units past what another requirement needs count as unrestricted electives, as on the requirements page.
  const counted = degree.requirements.filter((r) => r.units && r.categories.length);
  const overflow = () =>
    counted.filter((r) => !r.categories.includes('UE')).reduce((n, r) => n + Math.max(0, unitsIn(r.categories) - r.units!), 0) +
    unitsIn([...new Set([...taken.map((t) => t.category), ...slots.map((x) => x.category)])].filter((c) => !counted.some((r) => r.categories.includes(c))));
  for (const r of degree.requirements) {
    if (!r.units || r.categories.length === 0) continue;
    const left = r.units - unitsIn(r.categories) - (r.categories.includes('UE') ? overflow() : 0);
    for (const u of chunks(left)) {
      slots.push({ sem: null, units: u, category: r.categories[0]!, label: r.name, detail: '', programme: 'Primary degree', codes: [], kind: 'elective' });
    }
  }

  // Place: exchange semesters take electives first (credit transfers back), then spread the rest.
  const load = new Map<string, number>();
  for (const t of taken) if (t.sem) load.set(t.sem, (load.get(t.sem) ?? 0) + t.units);
  for (const s of slots) if (s.sem) load.set(s.sem, (load.get(s.sem) ?? 0) + s.units);
  const ahead = semesters.filter((s) => s.index >= current.index && s.type !== 3);
  const pool = () => slots.filter((s) => s.sem === null && s.kind !== 'basket');
  // Semesters already behind the student: electives were probably taken there, so spread the spaces over their spare room
  // for the student to fill in. They count as to pick until then.
  const past = semesters.filter((s) => s.index < current.index && s.type !== 3 && !exchangeSems.includes(s.id));
  for (const s of pool()) {
    const fit = (cap: number) =>
      [...past].filter((o) => (load.get(o.id) ?? 0) + s.units <= cap).sort((x, y) => (load.get(x.id) ?? 0) - (load.get(y.id) ?? 0) || x.index - y.index)[0];
    const sem = fit(band.target) ?? fit(band.hard);
    if (!sem) break;
    s.sem = sem.id;
    load.set(sem.id, (load.get(sem.id) ?? 0) + s.units);
  }
  for (const sem of ahead.filter((s) => exchangeSems.includes(s.id))) {
    // Unrestricted electives transfer most easily, then programme electives; GE pillars last.
    const order = (s: DraftSlot) => (s.category === electiveCategory ? 0 : s.category.startsWith('GE') ? 2 : 1);
    for (const s of pool().sort((a, b) => order(a) - order(b))) {
      if ((load.get(sem.id) ?? 0) + s.units > Math.min(EXCHANGE_UNITS, band.target)) break;
      s.sem = sem.id;
      s.kind = 'exchange';
      s.detail = `Exchange, mapped to ${s.label}.`;
      load.set(sem.id, (load.get(sem.id) ?? 0) + s.units);
    }
  }
  const blocked = new Set([...exchangeSems, ...internships.map((i) => i.sem)]);
  const open = ahead.filter((s) => !blocked.has(s.id));
  const earliest = (s: DraftSlot) => {
    if (!s.codes.length) return 1;
    const lv = Math.min(...s.codes.map(level));
    return lv <= 2 ? 1 : lv === 3 ? 2 : 3;
  };
  for (const s of slots.filter((x) => x.sem === null)) {
    const candidates = open.filter((o) => o.year >= Math.min(earliest(s), semesters.at(-1)!.year));
    const fit = (cap: number) =>
      [...candidates].filter((o) => (load.get(o.id) ?? 0) + s.units <= cap).sort((a, b) => (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0) || a.index - b.index)[0];
    const sem = fit(band.target) ?? fit(band.hard);
    // Left unplaced on purpose: the student decides between a special term, an overload or dropping something.
    if (!sem) continue;
    s.sem = sem.id;
    load.set(sem.id, (load.get(sem.id) ?? 0) + s.units);
  }
  return slots;
}

/** Helper for callers: what the draft's compulsory courses contribute, in SlotInput's shape. */
export function takenFromDrafts(drafts: readonly DraftModule[]) {
  return drafts.map((d) => ({ category: d.category, units: d.units, sem: d.sem, code: d.code }));
}
