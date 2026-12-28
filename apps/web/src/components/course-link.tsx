import { isFailed } from '@plannerpromax/domain';
import { courseUrl } from '@plannerpromax/nusmods';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { Link } from '@tanstack/react-router';
import { ExternalLink, LayoutGrid, MessageSquareText } from 'lucide-react';
import { useContext, type ReactNode } from 'react';
import { PlanContext } from '@/lib/plan-context';
import { useHoverMenu } from '@/lib/use-hover-menu';
import { cn } from '@/lib/utils';

/** The plan's course for a code, matching a course taken in place of it (e.g. on exchange) too. */
export function useCourseInPlan(code: string | undefined) {
  const plan = useContext(PlanContext)?.plan;
  const found = code ? (plan?.modules.filter((m) => m.code === code || m.mappedAs === code) ?? []) : [];
  return found.find((m) => !isFailed(m)) ?? found[0];
}

const LINK = 'rounded-sm underline decoration-line-strong underline-offset-2 hover:text-accent hover:decoration-accent';
export const ACTION =
  'inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-semibold no-underline motion-safe:animate-slide-out sm:min-h-7';

/** NUSMods' page for a course, and straight to what students say about it there. */
export function NusmodsLinks({ code, onClick, className }: { code: string; onClick?: () => void; className?: string }) {
  const url = courseUrl(code);
  if (!url) return null;
  return (
    <span className={cn('flex gap-1.5', className)}>
      {[
        { label: 'Reviews', href: `${url}#reviews`, Icon: MessageSquareText },
        { label: 'NUSMods', href: url, Icon: ExternalLink },
      ].map(({ label, href, Icon }) => (
        <a
          key={label}
          href={href}
          target="_blank"
          rel="noreferrer"
          onClick={onClick}
          className={cn(ACTION, 'border-line-strong bg-surface text-ink hover:border-accent hover:text-accent')}
        >
          {label} <Icon className="size-3.5" aria-hidden />
          <span className="sr-only">for {code} (new tab)</span>
        </a>
      ))}
    </span>
  );
}

/**
 * A course mention offering "Plan" (scrolled to it and highlighted) and "NUSMods". Opens on hover, tap or Enter.
 * Plain text when the course isn't in the plan, unless `explore`: that offers NUSMods and its reviews for any course. `beside` puts the buttons on the code's own row; otherwise they float above it.
 */
export function CourseLink({
  code,
  children,
  className,
  beside,
  explore,
  onOpenChange,
}: {
  code: string;
  children?: ReactNode;
  className?: string;
  beside?: boolean;
  explore?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const m = useCourseInPlan(code);
  const { open, setOpen, trigger, content } = useHoverMenu(onOpenChange);

  const url = courseUrl(code);
  if (explore ? !url : !m) return explore ? <span className={className}>{children ?? code}</span> : <>{children ?? code}</>;
  // Nothing to choose between: go straight to the plan.
  if (!url && m)
    return (
      <Link to="/plan" search={{ show: m.id }} className={cn(LINK, className)} title={`Show ${code} in your plan`}>
        {children ?? code}
      </Link>
    );

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger type="button" aria-haspopup={undefined} className={cn(LINK, open && 'text-accent decoration-accent', className)} {...trigger}>
        {children ?? code}
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          side={beside ? 'right' : 'top'}
          align={beside ? 'center' : 'start'}
          sideOffset={beside ? 8 : 4}
          collisionPadding={12}
          aria-label={`Open ${code}`}
          {...content}
          className={cn('flex gap-1.5 outline-none', explore ? 'z-[60]' : 'z-[45]', !beside && 'rounded-full border border-line bg-surface p-1 shadow-lg')}
        >
          {explore || !m || !url ? (
            <NusmodsLinks code={code} onClick={() => setOpen(false)} />
          ) : (
            <>
              <Link to="/plan" search={{ show: m.id }} onClick={() => setOpen(false)} className={cn(ACTION, 'border-accent bg-accent text-inverse')}>
                <LayoutGrid className="size-3.5" aria-hidden /> Plan
              </Link>
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                onClick={() => setOpen(false)}
                className={cn(ACTION, 'border-line-strong bg-surface text-ink [animation-delay:45ms] hover:border-accent hover:text-accent')}
              >
                NUSMods <ExternalLink className="size-3.5" aria-hidden />
                <span className="sr-only">(new tab)</span>
              </a>
            </>
          )}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
