import * as Popover from '@radix-ui/react-popover';
import { Check, ChevronDown, Copy, Plus } from 'lucide-react';
import { requirementProgress } from '@plannerpromax/curriculum';
import { unitBreakdown, type Plan } from '@plannerpromax/domain';
import { Link, useNavigate } from '@tanstack/react-router';
import { CalendarDays, GitCompare, MessageSquare, PanelLeftClose, PanelLeftOpen, Settings } from 'lucide-react';
import { useMemo, useState } from 'react';
import { nextKeyDate, shortDate } from '@/features/explore/key-dates';
import { BreakdownBar } from '@/features/overview/unit-breakdown';
import { useCurriculum } from '@/lib/curriculum';
import { useAllPlans } from '@/lib/hooks';
import { usePlan } from '@/lib/plan-context';
import { cn } from '@/lib/utils';
import { setNewPlanOpen } from '@/lib/new-plan';
import { plans } from '@/lib/plans';
import { copyShareLink } from '@/features/share/share-link';
import { openFeedback } from '@/features/feedback/feedback-store';
import { destinations } from './navigation';
import { Logo } from './logo';

const linkClass = 'flex items-center gap-2.5 rounded-[9px] px-3 py-2 text-sm font-medium text-ink/80 hover:bg-line/60 hover:text-ink [&.active]:bg-ink [&.active]:text-inverse';

/** Switches between saved plans. Shared by the desktop sidebar and the mobile top bar. */
const NEW = '__new__';
const COMPARE = '__compare__';
const SHARE = '__share__';

export function PlanSwitcher({ plan, compact = false, rail = false }: { plan: Plan; compact?: boolean; rail?: boolean }) {
  const all = useAllPlans() ?? [];
  const navigate = useNavigate();
  const [notice, setNotice] = useState('');
  const act = async (value: string) => {
    if (value === NEW) setNewPlanOpen(true);
    else if (value === COMPARE) await navigate({ to: '/compare' });
    else if (value === SHARE) {
      setNotice(await copyShareLink(plan));
      setTimeout(() => setNotice(''), 3000);
    } else await plans.setActive(value);
  };
  const item = 'flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm hover:bg-accent-soft focus-visible:bg-accent-soft';
  return <>
    <Popover.Root>
      <Popover.Trigger aria-label={'Active plan: ' + plan.name}
        className={cn('flex min-h-10 min-w-0 items-center justify-between gap-2 border-0 bg-transparent shadow-none text-sm font-semibold',
          compact ? 'max-w-[45vw] sm:text-base' : 'w-full', rail && 'size-10 shrink-0 justify-center px-0')}>
        <span className="truncate">{rail ? plan.name.trim().charAt(0).toUpperCase() : plan.name}</span>
        {!rail && <ChevronDown className="size-4 shrink-0" aria-hidden />}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content aria-label="Switch plan" align="start" sideOffset={8} collisionPadding={12}
          className="glass-menu z-[70] max-h-[var(--radix-popover-content-available-height)] w-64 max-w-[calc(100vw-24px)] overflow-y-auto rounded-2xl p-1.5 text-ink"
          onKeyDown={(event) => {
            if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const buttons = Array.from(event.currentTarget.querySelectorAll('button'));
            const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : index + (event.key === 'ArrowDown' ? 1 : -1);
            buttons[(next + buttons.length) % buttons.length]?.focus();
          }}>
          {all.map((p) => (
            <Popover.Close key={p.id} aria-pressed={p.id === plan.id} className={cn(item, 'aria-pressed:bg-accent-soft aria-pressed:font-semibold aria-pressed:text-accent')}
              onClick={() => { if (p.id !== plan.id) void act(p.id); }}>
              <span className="flex-1 break-words">{p.name}</span>
              {p.id === plan.id && <Check className="size-4 shrink-0" aria-hidden />}
            </Popover.Close>
          ))}
          <hr className="mx-2 my-1 border-line-strong" />
          <Popover.Close className={item} onClick={() => void act(NEW)}><Plus className="size-4" aria-hidden />New plan</Popover.Close>
          {all.length >= 2 && <Popover.Close className={item} onClick={() => void act(COMPARE)}><GitCompare className="size-4" aria-hidden />Compare plans</Popover.Close>}
          <Popover.Close className={item} onClick={() => void act(SHARE)}><Copy className="size-4" aria-hidden />Copy read-only link</Popover.Close>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
    {notice && <p role="status" className="dock-notice fixed bottom-20 left-1/2 z-50 m-0 -translate-x-1/2 rounded-lg bg-ink px-3 py-2 text-[13px] text-inverse md:bottom-6">{notice}</p>}
  </>;
}

/** Desktop navigation (md and up). Collapses to an icon rail. Available in Appearance as an alternative to the floating dock. */
export function AppSidebar({ plan, collapsed, onToggle }: { plan: Plan; collapsed: boolean; onToggle: () => void }) {
  const planCount = useAllPlans()?.length ?? 0;
  const link = cn(linkClass, collapsed && 'size-10 justify-center px-0');
  const toggleLabel = `${collapsed ? 'Expand' : 'Collapse'} sidebar (${shortcutLabel('B')})`;
  return (
    <nav
      aria-label="Main"
      className={cn(
        'sticky top-0 hidden h-dvh shrink-0 flex-col gap-3 overflow-y-auto overflow-x-hidden border-r border-line bg-sidebar py-4 motion-safe:transition-[width] motion-safe:duration-200 md:flex',
        collapsed ? 'w-16 items-center px-3' : 'w-60 px-4',
      )}
    >
      <div className={cn('flex items-center gap-2.5', !collapsed && 'px-1')}>
        <Logo className="size-7 shrink-0" />
        {!collapsed && <b className="text-[15px]">NUS PlannerProMax</b>}
      </div>

      <PlanSwitcher plan={plan} rail={collapsed} />

      <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
        {destinations.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <Link to={to} className={link} activeOptions={{ exact: to === '/' }} aria-label={collapsed ? label : undefined} title={collapsed ? label : undefined}>
              <Icon className="size-4 shrink-0" aria-hidden />
              {!collapsed && label}
            </Link>
          </li>
        ))}
      </ul>

      {!collapsed && <ThisSemester />}

      <div className={cn('mt-auto flex flex-col gap-0.5', collapsed && 'items-center')}>
        {planCount >= 2 && (
          <Link to="/compare" className={link} aria-label={collapsed ? 'Compare plans' : undefined} title={collapsed ? 'Compare plans' : undefined}>
            <GitCompare className="size-4 shrink-0" aria-hidden />
            {!collapsed && 'Compare plans'}
          </Link>
        )}
        <button
          type="button"
          onClick={openFeedback}
          className={cn(link, 'w-full hover:bg-line/60')}
          aria-label={collapsed ? 'Send feedback' : undefined}
          title={collapsed ? 'Send feedback' : undefined}
        >
          <MessageSquare className="size-4 shrink-0" aria-hidden />
          {!collapsed && 'Send feedback'}
        </button>
        <Link to="/settings" className={link} aria-label={collapsed ? 'Settings and data' : undefined} title={collapsed ? 'Settings and data' : undefined}>
          <Settings className="size-4 shrink-0" aria-hidden />
          {!collapsed && 'Settings and data'}
        </Link>
        <button type="button" onClick={onToggle} aria-label={toggleLabel} aria-expanded={!collapsed} title={toggleLabel} className={cn(link, 'w-full text-muted')}>
          {collapsed ? <PanelLeftOpen className="size-4 shrink-0" aria-hidden /> : <PanelLeftClose className="size-4 shrink-0" aria-hidden />}
          {!collapsed && (
            <>
              <span className="flex-1 text-left">Collapse</span>
              <kbd className="text-xs font-normal">{shortcutLabel('B')}</kbd>
            </>
          )}
        </button>
        {!collapsed && (
          <div className="m-1 flex flex-col gap-0.5 text-xs text-muted">
            <p className="m-0">Saved on this device only.</p>
            <p className="m-0">Unofficial; not affiliated with NUS.</p>
          </div>
        )}
      </div>
    </nav>
  );
}

/** Used only when the plan has no degree set. Same fallback as Home. */

/** Quiet summary under the nav: current semester, degree progress and the next key date. */
function ThisSemester() {
  const { plan, semesters } = usePlan();
  const curriculum = useCurriculum();
  const req = useMemo(() => (curriculum.status === 'ready' ? requirementProgress(curriculum.data, plan) : null), [curriculum, plan]);
  const known = req?.total.target ?? plan.combination?.totalUnits ?? null;
  const units = useMemo(() => unitBreakdown(plan, semesters, known, new Set(req?.unneeded)), [plan, semesters, known, req]);
  const target = known ?? units.done + units.thisSem + units.planned + units.toPick;
  const current = semesters.find((s) => s.id === plan.currentSem);
  const key = useMemo(() => nextKeyDate(plan, semesters, new Date()), [plan, semesters]);
  return (
    <section aria-label="This semester" className="flex flex-col gap-2.5 border-t border-line px-1 pt-3 text-[13px]">
      {current && (
        <Link to="/plan" search={{ sem: current.id }} className="group flex items-baseline justify-between gap-2">
          <span className="min-w-0">
            <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-muted">This semester</span>
            <span className="font-medium group-hover:text-accent">{current.label}</span>
          </span>
          <span className="shrink-0 text-muted">{units.thisSem}u</span>
        </Link>
      )}
      <Link to="/requirements" className="group flex flex-col gap-1.5">
        <BreakdownBar target={target} values={units} />
        <span className="text-muted group-hover:text-ink">{known ? `${units.done} of ${known}u done` : `${units.done}u done`}</span>
      </Link>
      {key && (
        <Link to="/explore" className="flex items-start gap-2 text-muted hover:text-ink">
          <CalendarDays className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0">
            <span className="block truncate text-ink">{key.title}</span>
            {shortDate(key.date)} · {key.inDays === 0 ? 'today' : key.inDays === 1 ? 'tomorrow' : `in ${key.inDays} days`}
          </span>
        </Link>
      )}
    </section>
  );
}

export function shortcutLabel(key: string) {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? `⌘${key}` : `Ctrl ${key}`;
}
