import { PlanPlanningWarnings } from './planning-warnings';
import { aimSpaces } from '@plannerpromax/curriculum';
import { Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { internshipSlotsMissing, syncInternshipSlots } from '@/features/exchange/internships';
import { GradingSync } from './grading-sync';
import { SetupReminder } from '@/features/setup/setup-reminder';
import { useTourOpen } from '@/features/tour/tour-store';
import { useCurriculum } from '@/lib/curriculum';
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
import './glass.css';
import { MobileTopBar } from './mobile-nav';
import { ThemeMenu } from './theme-menu';
import { PlanProblem } from './plan-problem';
import { Toaster } from './toaster';
import { CategorySync } from './category-sync';
import { PlanAlerts } from '@/features/alerts/plan-alerts';
import { FestiveDecor } from '@/features/festive/festive-decor';
import { DayPromptCard } from '@/features/day-prompts/day-prompt-card';
import { ReleaseNotice } from '@/features/settings/release-notice';
import { FeedbackPrompt } from '@/features/feedback/feedback-prompt';
import { useOpenVenue } from '@/features/venues/venue-store';
import { useFeedbackView } from '@/features/feedback/feedback-store';
import { later } from '@/lib/later';

// Opened on demand, so the first page doesn't wait for them.
const SetupWizard = later(() => import('@/features/setup/setup-wizard').then((m) => m.SetupWizard));
const GlobalPicker = later(() => import('@/features/plan/global-picker').then((m) => m.GlobalPicker));
const VenueSheet = later(() => import('@/features/venues/venue-sheet').then((m) => m.VenueSheet));
const FeedbackSheet = later(() => import('@/features/feedback/feedback-sheet').then((m) => m.FeedbackSheet));
const Tour = later(() => import('@/features/tour/tour').then((m) => m.Tour));

/** A new visitor goes to setup, so fetch it alongside the page's own code. */
export async function warmUp() {
  if (!(await db.plans.count())) void SetupWizard.preload();
}

/** True from the first time `now` is, so what was opened stays mounted and can slide away. */
function useOnce(now: boolean) {
  const [seen, setSeen] = useState(now);
  if (now && !seen) setSeen(true);
  return seen || now;
}

export function AppShell() {
  const state = useActivePlan();
  const background = wallpaper.useValue();
  const nav = desktopNav.useValue();
  const wide = useMedia('(min-width: 768px)');
  const sidebarMode = wide && nav === 'sidebar';
  const savedEdge = position.useValue();
  const edge = wide ? savedEdge : 'bottom';
  const hidden = dockMode.useValue() === 'hidden' && wide;
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [searchOpen, setSearchOpen] = useState(false);
  // Search unfolds from its pill in the top bar. On phones, or with the bar scrolled away, it opens as a dialog.
  const searchPill = useRef<HTMLDivElement>(null);
  const [searchAnchor, setSearchAnchor] = useState<HTMLElement | null>(null);
  const openSearch = () => {
    const pill = searchPill.current;
    const at = pill?.getBoundingClientRect();
    // Unfolds only where the bar has room for the search beside the folded pill.
    const room = at && at.right - pill!.parentElement!.getBoundingClientRect().left >= 640;
    setSearchAnchor(room && at.width > 0 && at.top >= 0 ? pill : null);
    setSearchOpen(true);
  };
  const creating = useNewPlanOpen();
  const searched = useOnce(searchOpen);
  const venueUsed = useOnce(useOpenVenue() !== null);
  const feedbackUsed = useOnce(useFeedbackView() !== 'closed');
  const touring = useTourOpen();
  // Once the page has settled, fetch the rest so it opens at once.
  const settled = state.status === 'ready';
  useEffect(() => {
    if (!settled) return;
    const t = setTimeout(() => [GlobalPicker, VenueSheet, FeedbackSheet].forEach((c) => c.preload()), 3000);
    return () => clearTimeout(t);
  }, [settled]);
  const navigate = useNavigate();
  // Stored like planView. Undefined only while loading, so the shell waits for it and the rail never jumps on reload.
  const sidebar = useLiveQuery(async () => (await db.meta.get('sidebarCollapsed'))?.value ?? '0');
  const collapsed = sidebar === '1';
  const toggleSidebar = () => void db.meta.put({ key: 'sidebarCollapsed', value: collapsed ? '0' : '1' });

  // One-off repair: internships added on the Exchange page used to get no credit space, so their units never counted.
  const active = state.status === 'ready' ? state.plan : null;
  // Every page sees spaces asking for what is still needed. Saving the plan stores the same.
  const curriculum = useCurriculum();
  const aimed = useMemo(() => {
    if (!active || curriculum.status !== 'ready') return null;
    const slots = aimSpaces(curriculum.data, active);
    return slots === active.slots ? active : { ...active, slots };
  }, [active, curriculum]);
  useEffect(() => {
    if (active && internshipSlotsMissing(active)) void plans.update(active.id, 'Added internship credit', syncInternshipSlots).catch(() => undefined);
  }, [active]);

  // Count the visit. Setup reports its own steps.
  const degreeId = active?.degreeId;
  useEffect(() => {
    if (degreeId === undefined) return;
    void facultyOf(degreeId).then((faculty) => recordVisit({ page: pathname, hasPlan: true, faculty }));
  }, [pathname, degreeId]);

  // Ctrl/Cmd+K opens course search from anywhere; Ctrl/Cmd+B collapses the desktop sidebar, where that is the chosen menu
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      const k = e.key.toLowerCase();
      if (k === 'k') {
        e.preventDefault();
        openSearch();
      } else if (k === 'b' && sidebarMode) {
        e.preventDefault();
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
        <SetupWizard
          onCancel={close}
          onDone={close}
          onImported={() => {
            setNewPlanOpen(false);
            void navigate({ to: '/' });
          }}
        />
      </>
    );
  }

  const { semesters, problems } = state;
  const plan = aimed ?? state.plan;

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
        <div className="planner-shell min-h-dvh md:flex" data-dock={sidebarMode ? 'sidebar' : hidden ? 'hidden' : edge} data-tinted={background !== 'Plain' || undefined}>
          <div aria-hidden className="wallpaper planner-wallpaper" data-wallpaper={background} />
          {sidebarMode && <AppSidebar plan={plan} collapsed={collapsed} onToggle={toggleSidebar} />}
          <PlanAlerts plan={plan} semesters={semesters}>
            {(bell, stack) => (
              <>
                <MobileTopBar plan={plan} onSearch={openSearch} bell={bell} />
                <div className="planner-content flex min-w-0 flex-1 flex-col">
                  <FestiveDecor />
                  {/* Slim desktop bar: the alert pill, search folded to an icon and the theme control. On phones only the pill's list shows, over the page. */}
                  <div data-searching={(searchOpen && searchAnchor !== null) || undefined} className="top-bar md:flex md:h-13 md:items-center md:gap-3 md:pl-9 md:pr-4">
                    {!sidebarMode && hidden && (
                      <div className="hidden md:flex">
                        <CompactMenu />
                      </div>
                    )}
                    {!sidebarMode && (
                      <div className="hidden min-w-0 max-w-28 md:flex lg:max-w-44">
                        <PlanSwitcher plan={plan} compact />
                      </div>
                    )}
                    {stack}
                    <div ref={searchPill} className="search-pill relative ml-auto hidden h-9 min-w-0 md:block">
                      <button
                        type="button"
                        onClick={openSearch}
                        aria-label="Search courses and venues"
                        title={`Search courses and venues (${shortcutLabel('K')})`}
                        className="flex size-full items-center rounded-full border border-line-strong bg-surface pl-[9px] text-accent shadow-[0_1px_2px_rgb(0_0_0/.06)] hover:border-accent"
                      >
                        <Search className="size-4 shrink-0" aria-hidden />
                      </button>
                    </div>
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
                    <ReleaseNotice />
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
          <div aria-hidden className="dock-ground" />
          {!sidebarMode && !hidden && <Dock edge={edge} />}
        </div>
        {searched && <GlobalPicker plan={plan} semesters={semesters} open={searchOpen} onOpenChange={setSearchOpen} anchor={wide ? searchAnchor : null} />}
        {touring && <Tour />}
        {venueUsed && <VenueSheet />}
        {feedbackUsed && <FeedbackSheet plan={plan} />}
        <DayPromptCard plan={plan} semesters={semesters} />
        <FeedbackPrompt />
      </PlanContext.Provider>
    </>
  );
}
