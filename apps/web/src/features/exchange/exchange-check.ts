import { hostCourses, hostNames, parseSemesterId, totalHostCredits, type CourseFacts, type Plan, type PlanModule } from '@plannerpromax/domain';
import { isUnlisted } from './mapped-course-row';

/** A normal NUS semester, and the most that most faculties transfer from one exchange semester. */
export const USUAL_LOAD = 20;
export const MAX_LOAD = 24;

export const STATUSES = ['approved', 'submitted', 'draft', 'rejected'] as const;
export type MappingStatus = (typeof STATUSES)[number];
export const STATUS_LABELS: Record<MappingStatus, string> = { draft: 'Draft', submitted: 'Submitted', approved: 'Approved', rejected: 'Rejected' };
export const statusOf = (m: PlanModule): MappingStatus => (m.mappingStatus || 'draft') as MappingStatus;

/** A host course mapped with no exact NUS course and no name for one yet. */
const unnamed = (m: PlanModule) => isUnlisted(m) && (!m.mappedAs || m.mappedAs === 'Unlisted course');
/** The NUS side of a mapping, as the student named it. */
export const nusName = (m: PlanModule) => (unnamed(m) ? 'No exact course' : m.mappedAs || m.code);

const COURSE_CODE = /^[A-Z]{2,4}\d{4}[A-Z]{0,2}$/;
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/** Summer and winter exchanges are a course or two, so the usual semester load doesn't apply. */
export const fullSemester = (plan: Plan, sem: string) => plan.exchangeSems.includes(sem) && parseSemesterId(sem)?.type !== 3;

export interface ExchangeCheck {
  /** NUS units by mapping status. */
  units: Record<MappingStatus, number>;
  /** Mapped courses by status. */
  counts: Record<MappingStatus, number>;
  /** Units mapped and not rejected. */
  mapped: number;
  warnings: string[];
  /** Units by what they count towards, largest first. Rejected mappings are left out. */
  towards: { label: string; units: number }[];
}

/** The live check for one exchange semester's mappings. */
export function exchangeCheck(
  plan: Plan,
  sem: string,
  {
    label,
    countsAs,
    programmes = [],
    facts,
  }: {
    label: (sem: string) => string;
    /** Display name for a category, e.g. "Major elective". */
    countsAs: (category: string) => string;
    /** Minors, second majors and specialisations a mapping can also count for. */
    programmes?: string[];
    facts?: (code: string) => CourseFacts | undefined;
  },
): ExchangeCheck {
  const rows = plan.modules.filter((m) => m.sem === sem && m.exchange);
  const units = { approved: 0, submitted: 0, draft: 0, rejected: 0 };
  const counts = { approved: 0, submitted: 0, draft: 0, rejected: 0 };
  for (const m of rows) {
    units[statusOf(m)] += m.units;
    counts[statusOf(m)] += 1;
  }
  const mapped = units.approved + units.submitted + units.draft;
  const warnings: string[] = [];

  if (rows.length && mapped < USUAL_LOAD && fullSemester(plan, sem)) warnings.push(`${USUAL_LOAD - mapped}u short of the usual ${USUAL_LOAD}u.`);
  if (mapped > MAX_LOAD) warnings.push(`${mapped}u is more than the ${MAX_LOAD}u most faculties transfer.`);

  for (const m of rows) if (statusOf(m) === 'rejected') warnings.push(`${nusName(m)} was rejected.`);

  // A host course listed twice for one NUS course, or the same NUS equivalent mapped twice.
  // Two NUS courses may share a host course: its credits are counted once.
  const twice = (key: (m: PlanModule) => string, show: (m: PlanModule) => string) => {
    const seen = new Set<string>();
    for (const m of rows) {
      const k = key(m);
      if (k && seen.has(k)) warnings.push(`${show(m)} is mapped twice.`);
      seen.add(k);
    }
  };
  for (const m of rows) {
    const names = hostCourses(m).map((c) => norm(c.name));
    const again = hostCourses(m).find((c, i) => names[i] && names.indexOf(names[i]!) < i);
    if (again) warnings.push(`${again.name.trim()} is mapped twice.`);
  }
  twice((m) => (unnamed(m) ? '' : norm(nusName(m))), nusName);

  // A mapped NUS course that is also planned, or precluded by a course, in another semester.
  const elsewhere = plan.modules.filter((m) => m.sem !== sem);
  for (const m of rows) {
    const codes = [isUnlisted(m) ? '' : m.code, m.mappedAs && COURSE_CODE.test(m.mappedAs) ? m.mappedAs : ''].filter(Boolean);
    for (const code of codes) {
      const other = elsewhere.find((o) => o.code === code || o.mappedAs === code || facts?.(code)?.preclusions?.includes(o.code) || facts?.(o.code)?.preclusions?.includes(code));
      if (other)
        warnings.push(other.code === code || other.mappedAs === code ? `${code} is also in ${label(other.sem)}.` : `${code} overlaps ${other.code} in ${label(other.sem)}.`);
    }
  }

  const sums = new Map<string, number>();
  const add = (key: string, u: number) => sums.set(key, (sums.get(key) ?? 0) + u);
  for (const m of rows) {
    if (statusOf(m) === 'rejected') continue;
    add(countsAs(m.category), m.units);
    for (const p of m.programmes) if (programmes.includes(p)) add(p, m.units);
  }
  const towards = [...sums].map(([l, u]) => ({ label: l, units: u })).sort((a, b) => b.units - a.units);

  return { units, counts, mapped, warnings, towards };
}

/** The mapping table as tab-separated rows, to paste into the faculty's SEP form or a spreadsheet. */
export function sepTable(rows: PlanModule[], systemLabel: string): string {
  return [
    ['NUS course', 'NUS units', 'Counts as', 'Host course', 'Host credits', 'Status'].join('\t'),
    ...rows.map((m) =>
      [
        isUnlisted(m) ? m.mappedAs || '' : m.mappedAs ? `${m.code} (${m.mappedAs})` : m.code,
        m.units,
        m.category,
        hostNames(m),
        totalHostCredits(m) === null ? '' : `${totalHostCredits(m)} ${systemLabel}`,
        m.mappingStatus || 'draft',
      ].join('\t'),
    ),
  ].join('\n');
}
