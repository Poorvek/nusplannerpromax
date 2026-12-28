import { CompactMenu } from './compact-menu';
import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { Search, Settings } from 'lucide-react';
import type { Plan } from '@plannerpromax/domain';
import { PlanSwitcher } from './app-sidebar';
import { Logo } from './logo';

/** Phone header: brand, plan switcher, search and settings. Hidden from md up. */
export function MobileTopBar({ plan, onSearch, bell, hiddenDock }: { hiddenDock?: boolean; plan: Plan; onSearch: () => void; bell?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-sidebar/70 px-3 pt-[env(safe-area-inset-top)] backdrop-blur md:hidden">
      {hiddenDock ? <CompactMenu /> : <Logo className="size-7 shrink-0 max-[380px]:hidden" />}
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
