import { Link } from '@tanstack/react-router';
import { useContext, type ReactNode } from 'react';
import { PlanContext } from '@/lib/plan-context';
import { cn } from '@/lib/utils';

/** The plan's course for a code, matching a course taken in place of it (e.g. on exchange) too. */
export function useCourseInPlan(code: string | undefined) {
  const plan = useContext(PlanContext)?.plan;
  return code ? plan?.modules.find((m) => m.code === code || m.mappedAs === code) : undefined;
}

/** A course mention that opens the Plan scrolled to it and highlighted. Plain text when the course isn't in the plan. */
export function CourseLink({ code, children, className }: { code: string; children?: ReactNode; className?: string }) {
  const m = useCourseInPlan(code);
  if (!m) return <>{children ?? code}</>;
  return (
    <Link
      to="/plan"
      search={{ show: m.id }}
      className={cn('rounded-sm underline decoration-line-strong underline-offset-2 hover:text-accent hover:decoration-accent', className)}
      title={`Show ${code} in your plan`}
    >
      {children ?? code}
    </Link>
  );
}
