import { Link, useNavigate } from '@tanstack/react-router';
import { GitCompare, Search, Settings } from 'lucide-react';
import { useState } from 'react';
import type { Plan } from '@plannerpromax/domain';
import { useAllPlans } from '@/lib/hooks';
import { setNewPlanOpen } from '@/lib/new-plan';
import { plans } from '@/lib/plans';
import { copyShareLink } from '@/features/share/share-link';
import { destinations } from './navigation';

const linkClass = 'flex items-center gap-2.5 rounded-[9px] px-3 py-2.5 text-sm font-medium text-[#3f3f46] hover:bg-line/60 hover:text-ink [&.active]:bg-ink [&.active]:text-white';

/** Switches between saved plans. Shared by the desktop sidebar and the mobile top bar. */
const NEW = '__new__';
const COMPARE = '__compare__';
const SHARE = '__share__';

export function PlanSwitcher({ plan, compact = false }: { plan: Plan; compact?: boolean }) {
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
      aria-label={compact ? 'Active plan' : undefined}
      className={compact ? 'min-h-10 min-w-0 max-w-[45vw] truncate bg-transparent text-base font-semibold' : '-mx-1 bg-transparent text-sm font-semibold'}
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
    <p role="status" className="fixed bottom-20 left-1/2 z-50 m-0 -translate-x-1/2 rounded-lg bg-ink px-3 py-2 text-[13px] text-white md:bottom-6">
      {notice}
    </p>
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

/** Desktop navigation (md and up). Phones use MobileTopBar and MobileTabBar instead. */
export function AppSidebar({ plan, onSearch }: { plan: Plan; onSearch: () => void }) {
  const planCount = useAllPlans()?.length ?? 0;
  return (
    <nav aria-label="Main" className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-4 border-r border-line bg-sidebar p-4 md:flex">
      <div className="flex items-center gap-2.5 px-1">
        <div aria-hidden className="flex size-7 items-center justify-center rounded-lg bg-ink text-[13px] font-bold text-white">
          P
        </div>
        <b className="text-[15px]">NUS PlannerProMax</b>
      </div>

      <PlanSwitcher plan={plan} />

      <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
        {destinations.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <Link to={to} className={linkClass} activeOptions={{ exact: to === '/' }}>
              <Icon className="size-4" aria-hidden />
              {label}
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-auto flex flex-col gap-0.5">
        <button type="button" onClick={onSearch} className="flex min-h-9 items-center justify-between rounded-[9px] border border-line-strong bg-surface px-3 text-[13px]">
          <span className="flex items-center gap-2">
            <Search className="size-4" aria-hidden />
            Search courses
          </span>
          <kbd className="text-xs text-muted">{shortcutLabel()}</kbd>
        </button>
        {planCount >= 2 && (
          <Link to="/compare" className={linkClass}>
            <GitCompare className="size-4" aria-hidden />
            Compare plans
          </Link>
        )}
        <Link to="/settings" className={linkClass}>
          <Settings className="size-4" aria-hidden />
          Settings and data
        </Link>
        <p className="m-1 text-xs text-muted">Saved on this device only. Unofficial; not affiliated with NUS.</p>
      </div>
    </nav>
  );
}

function shortcutLabel() {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K';
}
