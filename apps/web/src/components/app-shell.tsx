import { PlanPlanningWarnings } from './planning-warnings';
import { Outlet, useRouterState } from '@tanstack/react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { internshipSlotsMissing, syncInternshipSlots } from '@/features/exchange/internships';
import { GlobalPicker } from '@/features/plan/global-picker';
import { GradingSync } from './grading-sync';
import { SetupReminder } from '@/features/setup/setup-reminder';
import { SetupWizard } from '@/features/setup/setup-wizard';
import { Tour } from '@/features/tour/tour';
import { db } from '@/lib/db';
import { useActivePlan } from '@/lib/hooks';
import { setNewPlanOpen, useNewPlanOpen } from '@/lib/new-plan';
import { PlanContext } from '@/lib/plan-context';
import { plans } from '@/lib/plans';
import { facultyOf, recordVisit } from '@/lib/visits';
import { AppSidebar } from './app-sidebar';
import { MobileTabBar, MobileTopBar } from './mobile-nav';
import { ThemeMenu } from './theme-menu';
import { PlanProblem } from './plan-problem';
import { Toaster } from './toaster';
import { CategorySync } from './category-sync';
import { PlanAlerts } from '@/features/alerts/plan-alerts';
import { FestiveDecor } from '@/features/festive/festive-decor';
import { DayPromptCard } from '@/features/day-prompts/day-prompt-card';
import { FeedbackPrompt } from '@/features/feedback/feedback-prompt';
import { FeedbackSheet } from '@/features/feedback/feedback-sheet';

export function AppShell() {
  const state = useActivePlan();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [searchOpen, setSearchOpen] = useState(false);
  const creating = useNewPlanOpen();
  // Stored like planView. Undefined only while loading, so the shell waits for it and the rail never jumps on reload.
  const sidebar = useLiveQuery(async () => (await db.meta.get('sidebarCollapsed'))?.value ?? '0');
  const collapsed = sidebar === '1';
  const toggleSidebar = () => void db.meta.put({ key: 'sidebarCollapsed', value: collapsed ? '0' : '1' });

  // One-off repair: internships added on the Exchange page used to get no credit space, so their units never counted.
  const active = state.status === 'ready' ? state.plan : null;
  useEffect(() => {
    if (active && internshipSlotsMissing(active)) void plans.update(active.id, 'Added internship credit', syncInternshipSlots).catch(() => undefined);
  }, [active]);

  // Count the visit. Setup reports its own steps.
  const degreeId = active?.degreeId;
  useEffect(() => {
    if (degreeId === undefined) return;
    void facultyOf(degreeId).then((faculty) => recordVisit({ page: pathname, hasPlan: true, faculty }));
  }, [pathname, degreeId]);

  // Ctrl/Cmd+K opens course search from anywhere; Ctrl/Cmd+B collapses the desktop sidebar
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      const k = e.key.toLowerCase();
      if (k === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (k === 'b' && window.matchMedia?.('(min-width: 768px)').matches) {
        e.preventDefault();
        void db.meta.get('sidebarCollapsed').then((m) => db.meta.put({ key: 'sidebarCollapsed', value: m?.value === '1' ? '0' : '1' }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (state.status === 'loading' || sidebar === undefined) return <p className="p-8 text-muted">Opening your plan...</p>;
  if (state.status === 'empty' || creating) {
    const close = state.status === 'empty' ? undefined : () => setNewPlanOpen(false);
    return (
      <>
        <FestiveDecor />
        <SetupWizard onCancel={close} onDone={close} />
      </>
    );
  }

  const { plan, semesters, problems } = state;

  return (
    <>
      {/* Outside the keyed provider, so a note survives a plan switch (e.g. after importing a backup). */}
      <Toaster planId={plan.id} />
      <PlanContext.Provider key={plan.id} value={{ plan, semesters }}>
        <GradingSync plan={plan} semesters={semesters} />
        <CategorySync plan={plan} semesters={semesters} />
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-surface focus:p-2">
          Skip to content
        </a>
        <div className="min-h-dvh md:flex">
          <AppSidebar plan={plan} onSearch={() => setSearchOpen(true)} collapsed={collapsed} onToggle={toggleSidebar} />
          <PlanAlerts plan={plan} semesters={semesters} home={pathname === '/'}>
            {(bell, stack) => (
              <>
                <MobileTopBar plan={plan} onSearch={() => setSearchOpen(true)} bell={bell} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <FestiveDecor />
                  <div className="relative">
                    {/* Slim desktop bar so the theme control never sits on top of a page header. */}
                    <div className="hidden h-11 items-center justify-end px-4 md:flex">
                      <ThemeMenu />
                    </div>
                    {stack}
                  </div>
                  <main
                    id="main"
                    className="mx-auto flex w-full min-w-0 max-w-[1240px] flex-col gap-5 px-4 pb-[calc(5rem+env(safe-area-inset-bottom))] pt-5 sm:px-5 md:px-9 md:pb-7 md:pt-0"
                  >
                    {problems && <PlanProblem plan={plan} problem={problems[0]!} />}
                    <PlanPlanningWarnings plan={plan} />
                    <SetupReminder plan={plan} />
                    {/* Each page fades in when you switch tabs; the same page with new search params stays put. */}
                    <div key={pathname} className="flex min-w-0 animate-page-in flex-col gap-5">
                      <Outlet />
                    </div>
                  </main>
                </div>
              </>
            )}
          </PlanAlerts>
          <MobileTabBar />
        </div>
        <GlobalPicker plan={plan} semesters={semesters} open={searchOpen} onOpenChange={setSearchOpen} />
        <Tour />
        <FeedbackSheet plan={plan} />
        <DayPromptCard plan={plan} semesters={semesters} />
        <FeedbackPrompt />
      </PlanContext.Provider>
    </>
  );
}
