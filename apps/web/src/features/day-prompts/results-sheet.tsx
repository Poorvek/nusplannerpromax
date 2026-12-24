import { suAllowed, type Plan, type ResultGrade, type Semester } from '@plannerpromax/domain';
import { useState } from 'react';
import { toast } from '@/components/toaster';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { PopoverPicker } from '@/components/ui/pickers';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { shortDate, todaySgt } from '@/features/explore/key-dates';
import { recordResult, resultOptions } from '@/features/plan/plan-items';
import { semesterCalendar } from '@/lib/academic-calendar';
import { useCourseFacts } from '@/lib/course-facts';
import { plans } from '@/lib/plans';
import { coursesWithResults } from './day-prompts';

/** Every course with results this semester in one place, each with its grade picker. Grades save as they are picked. */
export function ResultsSheet({ plan, semesters, sem, onClose }: { plan: Plan; semesters: Semester[]; sem: string; onClose: () => void }) {
  const facts = useCourseFacts(plan, semesters);
  const semester = semesters.find((s) => s.id === sem)!;
  const courses = coursesWithResults(plan, semesters, sem);
  const closes = semesterCalendar(semester)?.suDeclaration?.[1];
  const [today] = useState(() => todaySgt(new Date()));

  const save = (id: string, code: string, grade: ResultGrade) =>
    plans
      .update(plan.id, `Recorded result for ${code}`, (d) => {
        const x = d.modules.find((m) => m.id === id);
        if (x) recordResult(x, grade);
      })
      .catch((e: Error) => toast(e.message, { undo: false }));

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="gap-4">
        <div>
          <DialogTitle>{semester.label} results</DialogTitle>
          <DialogDescription>Grades save as you pick them.</DialogDescription>
        </div>
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {courses.map((m) => (
            <li key={m.id} className="flex min-h-12 items-center gap-3 rounded-[10px] border border-line px-3 py-1.5 text-[13px]">
              <span className="min-w-0 flex-1">
                <b>{m.code}</b> <span className="text-muted">{m.title}</span>
              </span>
              <PopoverPicker
                label={`Grade for ${m.code}`}
                placeholder="Grade"
                options={resultOptions(m, facts(m.code)?.csu, suAllowed(m.code, facts(m.code))).map((g) => ({ value: g, label: g }))}
                value={m.final ? m.grade : ''}
                onChange={(g) => void save(m.id, m.code, g)}
                className="shrink-0"
              />
            </li>
          ))}
        </ul>
        {closes && closes.slice(0, 10) >= today && (
          <p className="m-0 text-[13px] text-muted">
            S/U closes {shortDate(closes)}, {closes.slice(11)} on myEduRec.
          </p>
        )}
        <Button variant="primary" onClick={onClose} className="min-h-11">
          Done
        </Button>
      </SheetContent>
    </Sheet>
  );
}
