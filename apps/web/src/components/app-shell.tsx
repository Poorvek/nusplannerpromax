import { PlanPlanningWarnings } from './planning-warnings';
import { Link, Outlet, useRouterState } from '@tanstack/react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { MessageSquare, Search, Settings } from 'lucide-react';
import { useEffect, useState } from 'react';
import { internshipSlotsMissing, syncInternshipSlots } from '@/features/exchange/internships';
import { GlobalPicker } from '@/features/plan/global-picker';
import { GradingSync } from './grading-sync';
import { SetupReminder } from '@/features/setup/setup-reminder';
import { SetupWizard } from '@/features/setup/setup-wizard';
import { Tour } from '@/features/tour/tour';
import { db } from '@/lib/db';
import { useActivePlan, useMedia } from '@/lib/hooks';
import { setNewPlanOpen, useNewPlanOpen } from '@/lib/new-plan';
import { PlanContext } from '@/lib/plan-context';
import { plans } from '@/lib/plans';
import { facultyOf, recordVisit } from '@/lib/visits';
import { AppSidebar, PlanSwitcher, shortcutLabel } from './app-sidebar';
import { CompactMenu } from './compact-menu';
import { Dock } from './dock';
import { dockMode, desktopNav, position, wallpaper } from '@/lib/appearance';
import { openFeedback } from '@/features/feedback/feedback-store';
import './glass.css';
import { MobileTopBar } from './mobile-nav';
import { ThemeMenu } from './theme-menu';
import { PlanProblem } from './plan-problem';
import { Toaster } from './toaster';
import { CategorySync } from './category-sync';
import { PlanAlerts } from '@/features/alerts/plan-alerts';
import { FestiveDecor } from '@/features/festive/festive-decor';
import { DayPromptCard } from '@/features/day-prompts/day-prompt-card';
import { FeedbackPrompt } from '@/features/feedback/feedback-prompt';
import { VenueSheet } from '@/features/venues/venue-sheet';
import { FeedbackSheet } from '@/features/feedback/feedback-sheet';

export function AppShell() {
  const state = useActivePlan();
  const background = wallpaper.useValue();
  const nav = desktopNav.useValue();
  const wide = useMedia('(min-width: 768px)');
  const sidebarMode = wide && nav === 'sidebar';
  const edge = position.useValue();
  const hidden = dockMode.useValue() === 'hidden';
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
        if (!sidebarMode) return desktopNav.set('sidebar');
        void db.meta.get('sidebarCollapsed').then((m) => db.meta.put({ key: 'sidebarCollapsed', value: m?.value === '1' ? '0' : '1' }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sidebarMode]);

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
        <div className="planner-shell min-h-dvh md:flex" data-dock={sidebarMode ? 'sidebar' : hidden ? 'hidden' : edge}>
          <div aria-hidden className="wallpaper planner-wallpaper" data-wallpaper={background} />
          {sidebarMode && <AppSidebar plan={plan} collapsed={collapsed} onToggle={toggleSidebar} />}
          <PlanAlerts plan={plan} semesters={semesters} home={pathname === '/'}>
            {(bell, stack) => (
              <>
                <MobileTopBar hiddenDock={hidden} plan={plan} onSearch={() => setSearchOpen(true)} bell={bell} />
                <div className="planner-content flex min-w-0 flex-1 flex-col">
                  <FestiveDecor />
                  {/* Slim desktop bar: the alert pill, a wide search and the theme control. On phones only the pill's list shows, over the page. */}
                  <div className="md:flex md:h-13 md:items-center md:gap-3 md:pl-9 md:pr-4">
                    {!sidebarMode && <div className="hidden min-w-0 max-w-28 md:flex lg:max-w-44"><PlanSwitcher plan={plan} compact /></div>}
                    {stack}
                    <button
                      type="button"
                      onClick={() => setSearchOpen(true)}
                      aria-label="Search courses and venues"
                      className="hidden h-9 min-w-0 flex-1 items-center gap-2 rounded-full border border-line-strong bg-surface px-3.5 text-[13px] text-muted shadow-[0_1px_2px_rgb(0_0_0/.06)] hover:border-accent hover:text-ink md:flex"
                    >
                      <Search className="size-4 shrink-0 text-accent" aria-hidden />
                      <span className="min-w-0 flex-1 truncate text-left">
                        Search<span className="hidden lg:inline"> courses, venues</span>
                      </span>
                      <kbd className="hidden shrink-0 text-xs lg:inline">{shortcutLabel('K')}</kbd>
                    </button>
                    {!sidebarMode && <div className="hidden md:flex">
                      {hidden && <CompactMenu />}
                      <button type="button" aria-label="Send feedback" onClick={openFeedback} className="rounded-full p-2 hover:bg-surface"><MessageSquare className="size-5" /></button>
                      <Link to="/settings" aria-label="Settings and data" className="rounded-full p-2 hover:bg-surface [&.active]:text-accent"><Settings className="size-5" /></Link>
                    </div>}
                    <div className="hidden shrink-0 md:block">
                      <ThemeMenu />
                    </div>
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
          {!sidebarMode && !hidden && <Dock edge={edge} />}
        </div>
        <GlobalPicker plan={plan} semesters={semesters} open={searchOpen} onOpenChange={setSearchOpen} />
        <Tour />
        <VenueSheet />
        <FeedbackSheet plan={plan} />
        <DayPromptCard plan={plan} semesters={semesters} />
        <FeedbackPrompt />
      </PlanContext.Provider>
    </>
  );
}
