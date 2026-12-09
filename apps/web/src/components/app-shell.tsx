import { Outlet } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { GlobalPicker } from '@/features/plan/global-picker';
import { SetupReminder } from '@/features/setup/setup-reminder';
import { SetupWizard } from '@/features/setup/setup-wizard';
import { Tour } from '@/features/tour/tour';
import { useActivePlan } from '@/lib/hooks';
import { setNewPlanOpen, useNewPlanOpen } from '@/lib/new-plan';
import { PlanContext } from '@/lib/plan-context';
import { AppSidebar } from './app-sidebar';
import { MobileTabBar, MobileTopBar } from './mobile-nav';

export function AppShell() {
  const state = useActivePlan();
  const [searchOpen, setSearchOpen] = useState(false);
  const creating = useNewPlanOpen();

  // Ctrl/Cmd+K opens course search from anywhere
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (state.status === 'loading') return <p className="p-8 text-muted">Opening your plan...</p>;
  if (state.status === 'empty') return <SetupWizard />;
  if (creating) return <SetupWizard onCancel={() => setNewPlanOpen(false)} onDone={() => setNewPlanOpen(false)} />;

  const { plan, semesters } = state;

  return (
    <PlanContext.Provider value={{ plan, semesters }}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-surface focus:p-2">
        Skip to content
      </a>
      <div className="min-h-dvh md:flex">
        <AppSidebar plan={plan} onSearch={() => setSearchOpen(true)} />
        <MobileTopBar plan={plan} onSearch={() => setSearchOpen(true)} />
        <main id="main" className="mx-auto flex w-full min-w-0 max-w-[1240px] flex-col gap-5 px-4 pb-[calc(5rem+env(safe-area-inset-bottom))] pt-5 sm:px-5 md:px-9 md:py-7">
          <SetupReminder plan={plan} />
          <Outlet />
        </main>
        <MobileTabBar />
      </div>
      <GlobalPicker plan={plan} semesters={semesters} open={searchOpen} onOpenChange={setSearchOpen} />
      <Tour />
    </PlanContext.Provider>
  );
}
