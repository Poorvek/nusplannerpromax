import { PlanningWarnings } from '@/components/planning-warnings';
import { buildDraftPlan, apcCourses, draftToPlanContent, resolveDegree } from '@plannerpromax/curriculum';
import { buildSemesters } from '@plannerpromax/domain';
import { ArrowLeft, ArrowRight, Smartphone, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useFestive } from '@/features/festive/festive-decor';
import { ThemeMenu } from '@/components/theme-menu';
import { Card } from '@/components/ui/card';
import { PickLook } from '@/features/settings/personalise';
import { wallpaper } from '@/lib/appearance';
import { importBackupFile } from '@/lib/backup';
import { useCurriculum } from '@/lib/curriculum';
import { db } from '@/lib/db';
import { gradingBasis } from '@/lib/nusmods';
import { plans } from '@/lib/plans';
import { cn, newId } from '@/lib/utils';
import { later } from '@/lib/later';
import { codeFromLink } from '@/lib/sync-state';
import { recordVisit } from '@/lib/visits';
import { markReleaseSeen } from '@/features/settings/releases';
import { startTourAfterSetup } from '@/features/tour/tour-store';
import { fillAssumedHistory, initialAnswers, unreviewedSems, type Update, type WizardState } from './answers';
import { StepAway, StepDegree, StepHistory, StepNow, StepProgrammes } from './steps';
import { Logo } from '@/components/logo';
import { toastImported } from '@/components/toaster';
import '@/components/glass.css';

const EnterCode = later(() => import('@/features/sync/enter-code').then((m) => m.EnterCode));

const STEPS = [
  { title: 'Your degree', lead: '' },
  { title: 'Minors and second majors', lead: '' },
  { title: 'Where you are now', lead: '' },
  { title: 'Exchange and internships', lead: '' },
  { title: 'What you have already taken', lead: '' },
  { title: 'Pick your look', lead: 'Change it any time in Settings, under Appearance.' },
] as const;
const HISTORY = 4;

/** First-run setup: short steps that end in a generated plan the student can edit. The look is per device, so extra plans skip that step. */
/** A second plan left as "My plan" becomes "My plan 2", so the plan switcher and Compare can tell them apart. */
async function uniqueName(name: string): Promise<string> {
  const taken = new Set((await db.plans.toArray()).map((p) => p.name));
  let n = 2;
  let candidate = name;
  while (taken.has(candidate)) candidate = `${name} ${n++}`;
  return candidate;
}

export function SetupWizard({ onCancel, onDone, onImported }: { onCancel?: () => void; onDone?: () => void; onImported?: () => void }) {
  const curriculum = useCurriculum();
  const [a, setA] = useState<WizardState>(initialAnswers);
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  /** Asking whether to check the semesters that still hold only guesses, before leaving the history step. */
  const [askReview, setAskReview] = useState(false);
  const [reviewLater, setReviewLater] = useState(false);
  /** Entering a sync code instead of answering the questions. */
  const [syncing, setSyncing] = useState(() => !onCancel && codeFromLink() !== '');
  // Only first-run setup is counted, not extra plans.
  const firstRun = !onCancel;
  const steps = firstRun ? STEPS : STEPS.slice(0, HISTORY + 1);
  const last = steps.length - 1;
  useEffect(() => {
    // Storage counts steps 1 to 5, then 6 for a finished plan. Picking a look still counts as step 5.
    if (firstRun) recordVisit({ setupStep: Math.min(step, HISTORY) + 1 });
  }, [firstRun, step]);
  useEffect(() => {
    // Each step opens at its top, not wherever the last one was scrolled to. (Chrome returns a promise here, so return nothing.)
    window.scrollTo(0, 0);
  }, [step]);
  useEffect(() => {
    // A new browser starts on this release, however setup ends (a plan, a backup or a sync code), so there is no update to announce.
    if (firstRun) void markReleaseSeen();
  }, [firstRun]);
  const reviewRef = useRef<HTMLButtonElement>(null);
  // The prompt sits below the list; on phones the footer is sticky, so bring it into view.
  useEffect(() => {
    if (!askReview) return;
    reviewRef.current?.scrollIntoView?.({ block: 'nearest' });
    reviewRef.current?.focus({ preventScroll: true });
  }, [askReview]);
  const set: Update = (change) =>
    setA((prev) => {
      const next = structuredClone(prev);
      change(next);
      return next;
    });

  const data = curriculum.status === 'ready' ? curriculum.data : null;
  const unchecked =
    data && step === HISTORY ? unreviewedSems(a, buildSemesters(a.matricYear, resolveDegree(data, a.degreeId, a.matricYear, a.combination)?.durationYears ?? 4)) : [];
  const canNext = step === 0 ? Boolean(data && a.degreeId && resolveDegree(data, a.degreeId, a.matricYear, a.combination)) : true;

  function goNext() {
    setAskReview(false);
    // Entering the history step: fill past semesters with the usual courses, once per set of answers.
    if (step + 1 === HISTORY && data) set((d) => fillAssumedHistory(data, d));
    setStep(step + 1);
  }

  /** The main button, once nothing is left to ask on this step. */
  const proceed = () => (step < last ? goNext() : void create());

  /** Enter moves on when nothing focused would use it: the page itself, or a choice that is already picked. */
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.defaultPrevented || step >= HISTORY || !canNext || syncing || askReview || busy) return;
      const t = e.target as HTMLElement;
      if (t.closest?.('[role="dialog"]')) return;
      const picked = t.getAttribute?.('role') === 'radio' && t.getAttribute('aria-checked') === 'true' && mainRef.current?.contains(t);
      if (t !== document.body && !picked) return;
      e.preventDefault();
      goNext();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  async function create() {
    const draft = data && a.degreeId ? buildDraftPlan(data, a) : null;
    if (!data || !draft) return;
    setBusy(true);
    setError('');
    try {
      // NUSMods says which past courses are CS/CU only and which allow S/U; offline, grades decide.
      const yearOf = (sem: string) => a.matricYear + Math.floor(draft.semesters.findIndex((s) => s.id === sem) / 3);
      const history = await Promise.all(a.history.map(async (h) => ({ ...h, ...(await gradingBasis(yearOf(h.sem), h.code)) })));
      const suTotal = draft.degree.suDefaults?.total ?? 32;
      const content = draftToPlanContent(data, { ...a, history }, draft, newId);
      await plans.create({
        name: await uniqueName(a.name.trim() || 'My plan'),
        matricYear: a.matricYear,
        currentSem: a.currentSem,
        entryQualified: a.entryQualified,
        entryPath: a.entryPath,
        degreeId: a.degreeId,
        combination: a.combination,
        // Courses taken on a past semester or summer exchange make their semester one too.
        exchangeSems: [...new Set([...a.exchangeSems, ...a.history.filter((h) => h.taken === 'exchange').map((h) => h.sem)])].sort(),
        exchangeHosts: Object.fromEntries(Object.entries(a.exchangeHosts).filter(([sem, host]) => a.exchangeSems.includes(sem) && host.trim())),
        internships: a.internships.map((i) => ({
          id: newId(),
          sem: i.sem,
          name: i.name || 'Internship',
          code: i.code ?? '',
          period: '',
          credit: i.units ? `${i.units} units` : '',
          notes: '',
        })),
        // With 20 or more units of advanced placement, NUS gives 20 S/U units instead of 32.
        suTotal: suTotal === 32 && apcCourses(a).reduce((n, c) => n + c.units, 0) >= 20 ? 20 : suTotal,
        suCarryCap: draft.degree.suDefaults?.carryCap ?? 12,
        // Medicine and Dentistry are graded without a GPA; students can still turn it on in Settings.
        hideGpa: (draft.degree.gradingSystem ?? 'nus-gpa') !== 'nus-gpa',
        setupComplete: true,
        acknowledgedWarnings: a.acknowledgedWarnings ?? [],
        ...content,
      });
      if (firstRun) recordVisit({ setupStep: HISTORY + 2 });
      void startTourAfterSetup();
      onDone?.();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  /** Semesters nobody checked: ask once whether to check them before moving on. */
  function next() {
    if (unchecked.length > 0 && !reviewLater) return setAskReview(true);
    proceed();
  }

  /** Scrolls to the first semester still holding only guesses and puts focus on its "Looks right" button. */
  function reviewNow() {
    setAskReview(false);
    const first = unchecked[0];
    if (!first) return;
    const section = document.getElementById(`history-${first.id}`);
    section?.scrollIntoView?.({ block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    section?.querySelector<HTMLElement>('[data-looks-right] [role=radio]')?.focus({ preventScroll: true });
  }

  async function importFile(file: File | undefined) {
    if (!file) return;
    try {
      const { plan, undoSettings } = await importBackupFile(file, 'My plan');
      toastImported(plan.name, undoSettings);
      onImported?.();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const current = steps[step]!;
  const background = wallpaper.useValue();
  const festive = useFestive();
  // The courses-taken step has long rows, and the look step a preview beside the choices: both get more room on wide screens.
  const wide = step >= HISTORY;
  const lead = step === HISTORY && a.assumedPool.length > 0 ? 'Confirm what you took.' : '';
  return (
    <main
      ref={mainRef}
      className="planner-shell flex min-h-dvh flex-col items-center gap-6 px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-5 sm:pt-10"
    >
      <div aria-hidden className="wallpaper planner-wallpaper" data-wallpaper={background} />
      <div className={cn('flex w-full max-w-2xl flex-wrap items-center justify-between gap-x-3 gap-y-2', wide && 'lg:max-w-4xl')}>
        <div className="flex items-center gap-2.5">
          <Logo className="size-7 shrink-0" />
          <b className="whitespace-nowrap text-[15px]">NUS PlannerProMax</b>
        </div>
        <div className="flex items-center gap-2">
          {/* First-time setup starts light and asks at its look step, next to the preview. */}
          {!firstRun && <ThemeMenu />}
          {onCancel && (
            <Button variant="ghost" size="sm" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      </div>

      {syncing && (
        <Card className="w-full max-w-2xl p-4 sm:p-7">
          <EnterCode setup={firstRun} onBack={() => setSyncing(false)} onDone={() => onImported?.()} />
        </Card>
      )}
      <Card className={cn('flex w-full max-w-2xl flex-col gap-5 p-4 sm:p-7', wide && 'lg:max-w-4xl', syncing && 'hidden')}>
        <div>
          <ol aria-label="Setup steps" className="m-0 mb-4 flex list-none gap-1.5 p-0">
            {steps.map((s, i) => (
              <li key={s.title} className="flex-1">
                <span className={`block h-1.5 rounded-full ${i <= step ? 'bg-accent' : 'bg-line'}`} />
                <span className="sr-only">
                  {s.title}
                  {i === step ? ' (current)' : i < step ? ' (done)' : ''}
                </span>
              </li>
            ))}
          </ol>
          <p className="m-0 text-xs font-semibold uppercase tracking-wider text-muted">
            Step {step + 1} of {steps.length}
          </p>
          <h1 className="m-0 mt-1 text-[26px] font-semibold leading-tight tracking-tight">{step === 0 ? 'Plan your whole degree in one place' : current.title}</h1>
          {step === 0 && festive && <p className="mb-0 mt-1.5 font-semibold text-muted">{festive.greeting}</p>}
          {(step === 0 || current.lead || lead) && <p className="mb-0 mt-1.5 text-muted">{step === 0 ? 'A few questions, then your full plan.' : lead || current.lead}</p>}
        </div>

        {step === 0 && (
          <button
            type="button"
            onClick={() => setSyncing(true)}
            className="flex w-full items-center gap-3 rounded-xl border border-accent bg-accent-soft p-3.5 text-left hover:bg-accent/15"
          >
            <Smartphone className="size-4.5 shrink-0 text-accent" aria-hidden />
            <span className="min-w-0 flex-1">
              <b className="block text-sm">{firstRun ? 'Already set up on another device?' : 'Have a plan on another device?'}</b>
              <span className="text-[13px] text-muted">{firstRun ? 'Enter your code and skip setup.' : 'Enter its code to open it here.'}</span>
            </span>
            <ArrowRight className="size-4.5 shrink-0 text-accent" aria-hidden />
          </button>
        )}

        {curriculum.status === 'loading' && <p className="m-0 text-muted">Loading degree data...</p>}
        {curriculum.status === 'error' && (
          <p role="alert" className="m-0 text-bad">
            Could not load degree data: {curriculum.message}
          </p>
        )}
        {data && (
          <>
            {step === 0 && <StepDegree data={data} a={a} set={set} />}
            {step === 1 && <StepProgrammes data={data} a={a} set={set} />}
            {step === 2 && <StepNow data={data} a={a} set={set} />}
            {step === 3 && <StepAway data={data} a={a} set={set} />}
            {step === HISTORY && <StepHistory data={data} a={a} set={set} />}
            {step === HISTORY + 1 && <PickLook />}
          </>
        )}

        {data && (
          <PlanningWarnings
            selection={a}
            acknowledged={a.acknowledgedWarnings}
            onAcknowledge={(id) =>
              set((d) => {
                d.acknowledgedWarnings = [...new Set([...(d.acknowledgedWarnings ?? []), id])].slice(-100);
              })
            }
          />
        )}

        {askReview && unchecked.length > 0 && (
          <div role="alert" className="flex flex-col gap-3 rounded-xl bg-warn-soft px-4 py-3 text-[13px] text-warn">
            <span>
              <b>Nothing ticked in {unchecked.length <= 3 ? unchecked.map((s) => s.label).join(', ') : `${unchecked.length} semesters`}.</b>
              <br />
              Courses you don’t tick are planned for later semesters.
            </span>
            <span className="flex flex-wrap gap-2">
              <Button ref={reviewRef} size="sm" variant="primary" onClick={reviewNow}>
                Tick them now
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setAskReview(false);
                  setReviewLater(true);
                  proceed();
                }}
              >
                Continue anyway
              </Button>
            </span>
          </div>
        )}

        {error && (
          <p role="alert" className="m-0 text-[13px] font-semibold text-bad">
            {error}
          </p>
        )}

        <div className="sticky bottom-0 -mx-4 -mb-4 flex items-center justify-between gap-2 border-t border-line bg-surface px-4 py-3 max-sm:rounded-b-[var(--radius-card)] sm:static sm:m-0 sm:bg-transparent sm:p-0 sm:pt-4">
          {step === 0 ? (
            <Button asChild variant="ghost" className="-ml-3.5">
              <label className="cursor-pointer">
                <Upload aria-hidden /> Import a backup
                <input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => void importFile(e.target.files?.[0])} />
              </label>
            </Button>
          ) : (
            <Button
              variant="ghost"
              className="-ml-3.5"
              onClick={() => {
                setAskReview(false);
                setStep(step - 1);
              }}
            >
              <ArrowLeft aria-hidden /> Back
            </Button>
          )}
          {step < last ? (
            <Button variant="primary" size="lg" disabled={!canNext} onClick={next}>
              {step === 1 || step === 3 ? 'Next' : 'Continue'} <ArrowRight aria-hidden />
            </Button>
          ) : (
            <Button
              variant="primary"
              size="lg"
              disabled={!data || busy}
              aria-label={busy ? 'Creating...' : 'Create my plan'}
              aria-busy={busy}
              className="relative overflow-hidden"
              onClick={next}
            >
              {busy && <span aria-hidden className="creation-progress absolute inset-x-0 bottom-0 h-1 bg-current" />}
              {busy ? 'Creating...' : 'Create my plan'}
            </Button>
          )}
        </div>
      </Card>
      <p className="m-0 max-w-xl text-center text-xs text-muted">Unofficial: confirm requirements on EduRec.</p>
    </main>
  );
}
