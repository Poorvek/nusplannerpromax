import { resolveDegree } from '@plannerpromax/curriculum';
import { isFailed, checkCourse, type Plan, type PlanModule, type Semester } from '@plannerpromax/domain';
import type { CourseFacts } from '@plannerpromax/domain';
import { abbreviate, findClashes, lessonGroups, solveChoices, taughtLessons, type PlacedLesson } from '@plannerpromax/nusmods';
import { ChevronDown, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { categoryFilter, filterContext } from '@/features/plan/course-filter';
import { factsFromDetail } from '@/lib/course-facts';
import { catalogueFacts, useCurriculum } from '@/lib/curriculum';
import { useNow } from '@/lib/hooks';
import { getModule, getModuleList } from '@/lib/nusmods';
import { backupPool, registeringSem, selectBackups } from './backups';

interface Row {
  module: PlanModule;
  /** Null when NUSMods could not be reached. */
  offered: boolean | null;
  backups: string[];
}

interface Result {
  rows: Row[];
  clashes: string[];
  acadYear: string | null;
}

const when = (l: PlacedLesson) => `${l.code} ${abbreviate(l.lessonType)} ${l.day.slice(0, 3)} ${l.startTime.slice(0, 2)}:${l.startTime.slice(2)}`;

/**
 * A short list to work through while CourseReg is open, for the semester it is for: is each planned course offered,
 * do the lessons clash, and what could replace it. NUSMods has no demand or bidding data, so none is shown.
 */
/** "2026-2027" or "2026/2027" as "AY2026/27". */
const ay = (y: string) => `AY${y.slice(0, 4)}/${y.slice(-2)}`;

export function CourseRegPanel({ plan, semesters, facts }: { plan: Plan; semesters: Semester[]; facts: (code: string) => CourseFacts | undefined }) {
  const curriculum = useCurriculum();
  const data = curriculum.status === 'ready' ? curriculum.data : null;
  const next = registeringSem(plan, semesters, useNow());
  const modules = useMemo(() => (next ? plan.modules.filter((m) => m.sem === next.id && !m.final && !m.exchange) : []), [plan.modules, next]);
  const [result, setResult] = useState<Result | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');

  const [open, setOpen] = useState(false);
  // Changes with anything the answers depend on, so an edit elsewhere on the page checks again.
  const inputs = next ? JSON.stringify([next.id, modules.map((m) => [m.id, m.code, m.category]), plan.timetable[next.id] ?? null]) : '';
  const run = useRef(0);
  useEffect(() => {
    run.current++; // a check still on its way is for the old courses
    setResult(null);
    setStatus('idle');
    if (open) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- opening is handled by the toggle
  }, [inputs]);

  async function load() {
    if (!next || modules.length === 0) return;
    const id = ++run.current;
    setStatus('loading');
    const year = Number(next.nusmodsYear.slice(0, 4));
    const type = next.type;
    try {
      const details = await Promise.all(modules.map((m) => getModule(year, m.code).catch(() => null)));
      const lessonsOf = details.map((d) => d?.value.semesterData.find((s) => s.semester === type)?.timetable ?? []);

      const manual = plan.timetable[next.id]?.modules ?? {};
      // Classes the student teaches take up time too.
      const ta = Object.entries(plan.timetable[next.id]?.ta ?? {}).filter(([code]) => !modules.some((m) => m.code === code));
      const teaching: PlacedLesson[] = (
        await Promise.all(
          ta.map(async ([code, taught]) => {
            const d = await getModule(year, code).catch(() => null);
            return taughtLessons(d?.value.semesterData.find((s) => s.semester === type)?.timetable ?? [], taught).map((l) => ({ ...l, code }));
          }),
        )
      ).flat();
      const choices = solveChoices(
        modules.map((m, i) => ({ code: m.code, lessons: lessonsOf[i]! })),
        manual,
        undefined,
        teaching,
      );
      const taking: PlacedLesson[] = modules.flatMap((m, i) => {
        const groups = lessonGroups(lessonsOf[i]!);
        return Object.entries(choices[m.code] ?? {}).flatMap(([lessonType, cls]) => (groups[lessonType]?.[cls] ?? []).map((l) => ({ ...l, code: m.code })));
      });
      const clashes = [...new Set(findClashes([...taking, ...teaching]).map(([a, b]) => `${when(a)} and ${when(b)}`))];

      const list = await getModuleList(year).catch(() => null);
      const degree = data && plan.degreeId ? resolveDegree(data, plan.degreeId, plan.matricYear, plan.combination) : null;
      const ctx = filterContext(data, plan);
      const inPlan = new Set(plan.modules.filter((m) => !isFailed(m)).map((m) => m.code));
      const okFacts = async (c: string) => {
        const { value } = await getModule(year, c);
        const merged = factsFromDetail(value, data ? catalogueFacts(data, c) : undefined, year);
        return !checkCourse(plan, semesters, c, next.id, (x) => (x === c ? merged : facts(x))).some((i) => i.severity === 'error');
      };

      const rows: Row[] = await Promise.all(
        modules.map(async (m, i) => {
          const detail = details[i]?.value;
          const group = degree?.requiredCourses.find((g) => g.codes.includes(m.code) && g.codes.length > 1);
          const pool = backupPool({
            code: m.code,
            alternatives: m.alternatives,
            groupCodes: group?.codes ?? [],
            filter: categoryFilter(m.category, degree?.categories[m.category] ?? m.category, ctx),
            list: list?.value ?? null,
            semType: type,
            inPlan,
          });
          return { module: m, offered: detail ? detail.semesterData.some((s) => s.semester === type) : null, backups: await selectBackups(pool, okFacts) };
        }),
      );
      if (id !== run.current) return;
      setResult({ rows, clashes, acadYear: details.find(Boolean)?.acadYear ?? null });
      setStatus('idle');
    } catch {
      if (id === run.current) setStatus('error');
    }
  }

  if (!next || modules.length === 0) return null;

  const stale = result && result.acadYear && result.acadYear !== next.nusmodsYear;
  const notOffered = result?.rows.filter((r) => r.offered === false).length ?? 0;

  return (
    <Card aria-labelledby="coursereg-title" className="p-0">
      <details
        className="group"
        onToggle={(e) => {
          const now = (e.currentTarget as HTMLDetailsElement).open;
          setOpen(now);
          if (now && !result && status !== 'loading') void load();
        }}
      >
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-4 [&::-webkit-details-marker]:hidden">
          <h2 id="coursereg-title" className="m-0 flex min-w-0 flex-wrap items-baseline gap-x-2 text-[15px] font-semibold">
            CourseReg for {next.label}
            <span className="text-[13px] font-normal text-muted">
              {modules.length} {modules.length === 1 ? 'course' : 'courses'}
            </span>
          </h2>
          <span className="flex shrink-0 items-center gap-2">
            {result && notOffered + result.clashes.length > 0 && <Badge tone="bad">{notOffered + result.clashes.length} to fix</Badge>}
            <ChevronDown className="size-4 text-muted transition-transform group-open:rotate-180" aria-hidden />
          </span>
        </summary>
        <div className="flex flex-col gap-3 px-4 pb-4" aria-live="polite">
          {status === 'loading' && <p className="m-0 text-[13px] text-muted">Checking NUSMods...</p>}
          {status === 'error' && (
            <p role="alert" className="m-0 text-[13px] text-bad">
              Could not check NUSMods.{' '}
              <button type="button" className="font-medium underline" onClick={() => void load()}>
                Try again
              </button>
            </p>
          )}
          {result && (
            <>
              {result.clashes.length > 0 && (
                <div role="alert" className="flex flex-col gap-1 rounded-xl bg-bad-soft px-3.5 py-2.5 text-[13px] text-bad">
                  <b className="flex items-center gap-1.5">
                    <TriangleAlert className="size-4" aria-hidden /> Lessons clash
                  </b>
                  <ul className="m-0 pl-5">
                    {result.clashes.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}
              <ul className="m-0 list-none p-0">
                {result.rows.map(({ module: m, offered, backups }) => (
                  <li key={m.id} className="flex flex-col gap-0.5 border-b border-line py-2 text-[13px] last:border-0">
                    <span className="flex items-baseline gap-2">
                      <span className="min-w-0 flex-1">
                        <b>{m.code}</b> <span className="text-muted">{m.title}</span>
                      </span>
                      {offered === null ? <Badge>Unknown</Badge> : offered ? <Badge tone="good">Offered</Badge> : <Badge tone="bad">Not offered in Sem {next.type}</Badge>}
                    </span>
                    {backups.length > 0 && (
                      <span className="text-muted">
                        {offered === false ? 'Swap for' : 'Backup'}: {backups.join(', ')}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              <div className="flex flex-col gap-0.5 text-xs text-muted">
                {stale && (
                  <>
                    <p className="m-0">Using {ay(result.acadYear ?? '')} data.</p>
                    <p className="m-0">{ay(next.nusmodsYear)} isn’t on NUSMods yet.</p>
                  </>
                )}
                <p className="m-0">NUSMods has no demand figures.</p>
                <p className="m-0">Confirm on CourseReg.</p>
              </div>
            </>
          )}
        </div>
      </details>
    </Card>
  );
}
