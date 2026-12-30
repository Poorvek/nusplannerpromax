import { residentialCourse } from '@plannerpromax/curriculum';
import { BookOpen, ExternalLink } from 'lucide-react';

/** Keep college-only eligibility and approval conditions visible at the point of choosing a course. */
export function ResidentialCourseNote({ code }: { code: string }) {
  const note = residentialCourse(code);
  if (!note) return null;
  return (
    <aside className="rounded-xl border border-line bg-surface-alt p-3 text-xs leading-relaxed">
      <p className="mb-1 mt-0 flex items-center gap-1.5 font-semibold">
        <BookOpen aria-hidden className="size-3.5 shrink-0" />
        {note.college}
      </p>
      <p className="m-0 text-muted">{note.detail}</p>
      <a href={note.source} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-accent underline">
        NUS programme requirements
        <ExternalLink aria-hidden className="size-3" />
      </a>
    </aside>
  );
}
