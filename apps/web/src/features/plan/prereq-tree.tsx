import { isRejected, prereqNode, type CourseFacts, type Issue, type Plan, type PrereqNode, type Semester } from '@plannerpromax/domain';
import { Check } from 'lucide-react';
import { CourseLink } from '@/components/course-link';
import { cn } from '@/lib/utils';

/** What a course needs, drawn as branches: green is done, amber needs a look, plain is still to take. */
export function PrereqTree({ issue, className }: { issue: Pick<Issue, 'code' | 'kind' | 'tree'>; className?: string }) {
  if (!issue.tree) return null;
  return (
    <div role="group" aria-label={`What ${issue.code} needs`} className={cn('flex text-xs text-ink max-sm:flex-col sm:items-center', className)}>
      <CourseLink explore code={issue.code} className="shrink-0 self-start rounded-md bg-accent px-2 py-1 font-semibold text-white no-underline hover:text-white sm:self-center" />
      <span aria-hidden className="shrink-0 bg-line-strong max-sm:ml-4 max-sm:h-2.5 max-sm:w-px sm:h-px sm:w-3" />
      <Branch node={issue.tree} same={issue.kind === 'coreq'} />
    </div>
  );
}

/** The rule for a course whose prerequisites the plan already meets; null when there is none, or a warning covers it. */
export function metPrereqs(plan: Plan, semesters: readonly Semester[], code: string, sem: string, facts: (code: string) => CourseFacts | undefined): PrereqNode | null {
  const tree = facts(code)?.prereqTree;
  const others = plan.modules.filter((m) => m.code !== code && !isRejected(m));
  const node = tree ? prereqNode(tree, { ...plan, modules: others }, semesters, sem) : null;
  return node?.status === 'met' ? node : null;
}

function Branch({ node, same }: { node: PrereqNode; same?: boolean }) {
  const options = node.options ?? [node];
  const all = !node.options || node.need === options.length;
  const courses = options.filter((x) => !x.options);
  const groups = options.filter((x) => x.options);
  const word = !node.options ? 'needs' : all ? 'all of' : node.need === 1 ? 'one of' : `${node.need} of`;
  const chips = (
    <ul className="m-0 flex min-w-0 list-none flex-wrap gap-1 p-0">
      {courses.map((x) => (
        <li key={x.label}>
          <Course node={x} />
        </li>
      ))}
    </ul>
  );
  const rows = [...(courses.length ? [chips] : []), ...groups.map((x, i) => <Branch key={i} node={x} />)];
  return (
    // Phones: the word sits above its courses, so deep branches keep their width.
    <div className="flex min-w-0 flex-1 items-stretch gap-2 max-sm:flex-col max-sm:gap-1">
      <span className="flex shrink-0 items-center font-medium text-muted">{same ? `with ${word === 'needs' ? '' : word}` : word}</span>
      {groups.length ? (
        <ul className="m-0 flex min-w-0 flex-1 list-none flex-col p-0">
          {rows.map((row, i) => (
            // Each branch draws its half of the trunk, so the line starts at the first one and ends at the last.
            <li key={i} className="relative py-1 pl-3">
              <span
                aria-hidden
                className={cn('absolute left-0 w-px bg-line-strong', i === 0 ? 'top-0 sm:top-1/2' : 'top-0', i === rows.length - 1 ? 'max-sm:h-4 sm:bottom-1/2' : 'bottom-0')}
              />
              <span aria-hidden className="absolute left-0 top-4 h-px w-2 bg-line-strong sm:top-1/2" />
              {row}
            </li>
          ))}
        </ul>
      ) : (
        <div className={cn('flex min-w-0 flex-1 items-center py-0.5', options.length > 1 && 'border-l border-line-strong pl-2.5')}>{chips}</div>
      )}
    </div>
  );
}

function Course({ node }: { node: PrereqNode }) {
  const check = node.status === 'unknown' || node.lateIn;
  const code = /^[A-Z]+\d+[A-Z0-9]*/.exec(node.label)?.[0] ?? '';
  return (
    <CourseLink
      explore
      code={code}
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-1.5 py-1 font-semibold no-underline hover:border-accent',
        node.status === 'met' ? 'border-transparent bg-good-soft text-good' : check ? 'border-transparent bg-warn-soft text-warn' : 'border-line-strong bg-surface',
      )}
    >
      {node.status === 'met' && <Check className="size-3" aria-label="Done" />}
      {node.label}
      {node.lateIn && <span className="font-normal">too late, in {node.lateIn}</span>}
    </CourseLink>
  );
}
