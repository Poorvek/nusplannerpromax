import { requirementProgress } from '@plannerpromax/curriculum';
import { unitBreakdown, type Plan } from '@plannerpromax/domain';
import { Link, useNavigate } from '@tanstack/react-router';
import { CalendarDays, GitCompare, MessageSquare, PanelLeftClose, PanelLeftOpen, Search, Settings } from 'lucide-react';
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
  const select = (
    <select
      aria-label={compact ? 'Active plan' : rail ? `Plan: ${plan.name}` : undefined}
      className={
        compact
          ? 'min-h-10 min-w-0 max-w-[45vw] truncate bg-transparent text-base font-semibold'
          : rail
            ? 'absolute inset-0 cursor-pointer opacity-0'
            : '-mx-1 bg-transparent text-sm font-semibold'
      }
      value={plan.id}
      onChange={(e) => void act(e.target.value)}
    >
      {all.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
      <option value={NEW}>+ New plan</option>
      {all.length >= 2 && <option value={COMPARE}>Compare plans</option>}
      <option value={SHARE}>Copy read-only link</option>
    </select>
  );
  const toast = notice && (
    <p role="status" className="fixed bottom-20 left-1/2 z-50 m-0 -translate-x-1/2 rounded-lg bg-ink px-3 py-2 text-[13px] text-inverse md:bottom-6">
      {notice}
    </p>
  );
  if (rail)
    return (
      <>
        {/* The real select sits invisibly over the initial, so the native plan list still opens. */}
        <label
          title={`Plan: ${plan.name}`}
          className="relative flex size-10 shrink-0 items-center justify-center rounded-[9px] border border-line-strong bg-surface text-sm font-semibold focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent"
        >
          <span aria-hidden>{plan.name.trim().charAt(0).toUpperCase() || 'P'}</span>
          {select}
        </label>
        {toast}
      </>
    );
  if (compact)
    return (
      <>
        {select}
        {toast}
      </>
    );
  return (
    <>
      <label className="flex flex-col gap-1 rounded-[9px] border border-line-strong bg-surface px-3 py-2">
        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Plan</span>
        {select}
      </label>
      {toast}
    </>
  );
}

/** Desktop navigation (md and up). Collapses to an icon rail. Phones use MobileTopBar and MobileTabBar instead. */
export function AppSidebar({ plan, onSearch, collapsed, onToggle }: { plan: Plan; onSearch: () => void; collapsed: boolean; onToggle: () => void }) {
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
        <div aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-ink text-[13px] font-bold text-inverse">
          P
        </div>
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
        {collapsed ? (
          <button type="button" onClick={onSearch} aria-label="Search courses" title={`Search courses (${shortcutLabel('K')})`} className={cn(link, 'hover:bg-line/60')}>
            <Search className="size-4" aria-hidden />
          </button>
        ) : (
          <button type="button" onClick={onSearch} className="flex min-h-9 items-center justify-between rounded-[9px] border border-line-strong bg-surface px-3 text-[13px]">
            <span className="flex items-center gap-2">
              <Search className="size-4" aria-hidden />
              Search courses
            </span>
            <kbd className="text-xs text-muted">{shortcutLabel('K')}</kbd>
          </button>
        )}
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

function shortcutLabel(key: string) {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? `⌘${key}` : `Ctrl ${key}`;
}
