import type { CurriculumData } from '@plannerpromax/curriculum';
import { codesInText, studyYear, type CourseFacts, type Plan, type PrereqTree, type Semester } from '@plannerpromax/domain';
import type { ModuleDetail } from '@plannerpromax/nusmods';
import { useEffect, useMemo, useState } from 'react';
import { catalogueFacts, useCurriculum } from './curriculum';
import { getModule } from './nusmods';

/** Merges what NUSMods says about a course over the bundled catalogue: NUSMods is newer and has exam dates. */
export function factsFromDetail(detail: ModuleDetail, base?: CourseFacts): CourseFacts {
  const exams: Record<number, string> = {};
  for (const s of detail.semesterData) if (s.examDate) exams[s.semester] = s.examDate;
  const hours = Array.isArray(detail.workload) ? detail.workload.reduce((n, h) => n + h, 0) : 0;
  return {
    prereqTree: (detail.prereqTree as PrereqTree | undefined) ?? base?.prereqTree ?? null,
    offered: detail.semesterData.length ? detail.semesterData.map((s) => s.semester) : base?.offered,
    preclusions: detail.preclusion ? codesInText(detail.preclusion, detail.moduleCode) : base?.preclusions,
    exams,
    su: detail.attributes ? detail.attributes.su === true : undefined,
    csu: detail.gradingBasisDescription ? /satisfactory/i.test(detail.gradingBasisDescription) : undefined,
    weeklyHours: hours > 0 ? hours : undefined,
  };
}

const CONCURRENCY = 4;

/**
 * Course facts for every module in a plan. Starts from the bundled catalogue (works offline),
 * then fills in from NUSMods, cached in IndexedDB, as responses arrive.
 */
export function useCourseFacts(plan: Plan, semesters: readonly Semester[]) {
  const curriculum = useCurriculum();
  const data: CurriculumData | null = curriculum.status === 'ready' ? curriculum.data : null;
  const [live, setLive] = useState<Record<string, CourseFacts>>({});

  const wanted = useMemo(() => {
    const out = new Map<string, number>();
    for (const m of plan.modules) {
      // Finished courses only matter this academic year, while they can still be S/U'd.
      if (m.final && studyYear(m.sem) < studyYear(plan.currentSem)) continue;
      const sem = semesters.find((s) => s.id === m.sem);
      out.set(m.code, Number(sem?.nusmodsYear.slice(0, 4) ?? plan.matricYear));
    }
    return out;
  }, [plan.modules, plan.matricYear, plan.currentSem, semesters]);

  useEffect(() => {
    let cancelled = false;
    // moving a course to another academic year must reload its exams and prerequisites
    const queue = [...wanted].filter(([code, year]) => !live[`${year}:${code}`]);
    const worker = async () => {
      for (let next = queue.shift(); next && !cancelled; next = queue.shift()) {
        const [code, year] = next;
        // Future years are not on NUSMods yet: fall back to the latest year that is.
        for (const y of [year, year - 1, year - 2]) {
          try {
            const { value } = await getModule(y, code);
            if (!cancelled) setLive((prev) => ({ ...prev, [`${year}:${code}`]: factsFromDetail(value, data ? catalogueFacts(data, code) : undefined) }));
            break;
          } catch {
            // offline or unknown on NUSMods for this year: try an earlier one, else the catalogue facts stand
          }
        }
      }
    };
    void Promise.all(Array.from({ length: CONCURRENCY }, worker));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, data]);

  return useMemo(() => {
    return (code: string): CourseFacts | undefined => live[`${wanted.get(code)}:${code}`] ?? (data ? catalogueFacts(data, code) : undefined);
  }, [live, data, wanted]);
}
