import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { Search, Settings } from 'lucide-react';
import type { Plan } from '@plannerpromax/domain';
import { PlanSwitcher } from './app-sidebar';
import { destinations } from './navigation';

/** Phone header: brand, plan switcher, search and settings. Hidden from md up. */
export function MobileTopBar({ plan, onSearch, bell }: { plan: Plan; onSearch: () => void; bell?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-sidebar/95 px-3 pt-[env(safe-area-inset-top)] backdrop-blur md:hidden">
      <div aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-ink text-[13px] font-bold text-inverse max-[380px]:hidden">
        P
      </div>
      <PlanSwitcher plan={plan} compact />
      <span className="ml-auto flex shrink-0 items-center">
        {bell}
        <button
          type="button"
          onClick={onSearch}
          aria-label="Search courses and venues"
          className="flex size-11 items-center justify-center rounded-[9px] text-ink hover:bg-line/60"
        >
          <Search className="size-5" aria-hidden />
        </button>
        <Link to="/settings" aria-label="Settings and data" className="flex size-11 items-center justify-center rounded-[9px] text-ink hover:bg-line/60 [&.active]:text-accent">
          <Settings className="size-5" aria-hidden />
        </Link>
      </span>
    </header>
  );
}

/** Phone bottom tab bar, within thumb reach. Hidden from md up. */
export function MobileTabBar() {
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-sidebar/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <ul className="m-0 grid list-none grid-cols-5 p-0">
        {destinations.map(({ to, label, short, icon: Icon }) => (
          <li key={to}>
            <Link
              to={to}
              aria-label={label}
              activeOptions={{ exact: to === '/' }}
              className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted [&.active]:text-accent"
            >
              <Icon className="size-5" aria-hidden />
              {short}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
