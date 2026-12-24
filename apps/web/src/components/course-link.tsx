import { isFailed } from '@plannerpromax/domain';
import { courseUrl } from '@plannerpromax/nusmods';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { Link } from '@tanstack/react-router';
import { ExternalLink, LayoutGrid } from 'lucide-react';
import { useContext, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { PlanContext } from '@/lib/plan-context';
import { cn } from '@/lib/utils';

/** The plan's course for a code, matching a course taken in place of it (e.g. on exchange) too. */
export function useCourseInPlan(code: string | undefined) {
  const plan = useContext(PlanContext)?.plan;
  const found = code ? (plan?.modules.filter((m) => m.code === code || m.mappedAs === code) ?? []) : [];
  return found.find((m) => !isFailed(m)) ?? found[0];
}

/** Short enough to feel instant, long enough that passing over a list opens nothing. */
const OPEN_MS = 110;
/** Time to move from the code to the buttons. */
const CLOSE_MS = 160;

const LINK = 'rounded-sm underline decoration-line-strong underline-offset-2 hover:text-accent hover:decoration-accent';
const ACTION = 'inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-semibold no-underline motion-safe:animate-slide-out sm:min-h-7';

/**
 * A course mention offering "Plan" (scrolled to it and highlighted) and "NUSMods". Opens on hover, tap or Enter.
 * Plain text when the course isn't in the plan. `beside` puts the buttons on the code's own row; otherwise they float above it.
 */
export function CourseLink({
  code,
  children,
  className,
  beside,
  onOpenChange,
}: {
  code: string;
  children?: ReactNode;
  className?: string;
  beside?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const m = useCourseInPlan(code);
  const [open, setOpenState] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const byKeyboard = useRef(false);
  const pressedWith = useRef('');
  useEffect(() => () => clearTimeout(timer.current), []);

  if (!m) return <>{children ?? code}</>;
  const url = courseUrl(code);
  // Nothing to choose between: go straight to the plan.
  if (!url)
    return (
      <Link to="/plan" search={{ show: m.id }} className={cn(LINK, className)} title={`Show ${code} in your plan`}>
        {children ?? code}
      </Link>
    );

  const setOpen = (o: boolean) => {
    clearTimeout(timer.current);
    if (o === open) return;
    setOpenState(o);
    onOpenChange?.(o);
  };
  const later = (o: boolean, ms: number) => (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(o), ms);
  };

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger
        type="button"
        aria-haspopup={undefined}
        className={cn(LINK, open && 'text-accent decoration-accent', className)}
        onPointerEnter={(e) => {
          byKeyboard.current = false;
          later(true, OPEN_MS)(e);
        }}
        onPointerLeave={later(false, CLOSE_MS)}
        onPointerDown={(e) => {
          // Hovering already opened it, so a mouse click must not close it again.
          pressedWith.current = e.pointerType;
          clearTimeout(timer.current);
        }}
        onClick={(e) => {
          byKeyboard.current = pressedWith.current === '';
          if (pressedWith.current === 'mouse') {
            e.preventDefault();
            setOpen(true);
          }
          pressedWith.current = '';
        }}
      >
        {children ?? code}
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          side={beside ? 'right' : 'top'}
          align={beside ? 'center' : 'start'}
          sideOffset={beside ? 8 : 4}
          collisionPadding={12}
          // Not a dialog: prompts that wait for dialogs to close should stay put.
          role="group"
          aria-label={`Open ${code}`}
          // Only the keyboard moves focus; hovering must not take it from a field.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            if (byKeyboard.current) (e.currentTarget as HTMLElement).querySelector('a')?.focus();
          }}
          onCloseAutoFocus={(e) => !byKeyboard.current && e.preventDefault()}
          onPointerEnter={() => clearTimeout(timer.current)}
          onPointerLeave={later(false, CLOSE_MS)}
          // The page around the code may react to clicks too.
          onClick={(e) => e.stopPropagation()}
          className={cn('z-[45] flex gap-1.5 outline-none', !beside && 'rounded-full border border-line bg-surface p-1 shadow-lg')}
        >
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
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
