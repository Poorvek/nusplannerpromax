import { buildDraftPlan, draftToPlanContent, resolveDegree } from '@plannerpromax/curriculum';
import { ArrowLeft, ArrowRight, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { readJsonFile } from '@/lib/backup';
import { useCurriculum } from '@/lib/curriculum';
import { plans } from '@/lib/plans';
import { newId } from '@/lib/utils';
import { fillAssumedHistory, initialAnswers, type Update, type WizardState } from './answers';
import { StepPreview } from './preview';
import { StepAway, StepDegree, StepHistory, StepNow, StepProgrammes } from './steps';

const STEPS = [
  { title: 'Your degree', lead: '' },
  { title: 'Minors and second majors', lead: '' },
  { title: 'Where you are now', lead: '' },
  { title: 'Exchange and internships', lead: '' },
  { title: 'What you have already taken', lead: '' },
  { title: 'Your plan', lead: 'You can change anything later.' },
] as const;

/** First-run setup: six short steps that end in a generated plan the student can accept and edit. */
export function SetupWizard({ onCancel, onDone }: { onCancel?: () => void; onDone?: () => void }) {
  const curriculum = useCurriculum();
  const [a, setA] = useState<WizardState>(initialAnswers);
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set: Update = (change) =>
    setA((prev) => {
      const next = structuredClone(prev);
      change(next);
      return next;
    });

  const data = curriculum.status === 'ready' ? curriculum.data : null;
  const draft = useMemo(() => (data && a.degreeId && step === STEPS.length - 1 ? buildDraftPlan(data, a) : null), [data, a, step]);
  const canNext = step === 0 ? Boolean(data && a.degreeId && resolveDegree(data, a.degreeId, a.matricYear)) : true;

  async function create() {
    if (!data || !draft) return;
    setBusy(true);
    setError('');
    try {
      const content = draftToPlanContent(data, a, draft, newId);
      await plans.create({
        name: a.name.trim() || 'My plan',
        matricYear: a.matricYear,
        currentSem: a.currentSem,
        entryQualified: a.entryQualified,
        degreeId: a.degreeId,
        combination: a.combination,
        exchangeSems: a.exchangeSems,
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
        suTotal: draft.degree.suDefaults?.total ?? 32,
        suCarryCap: draft.degree.suDefaults?.carryCap ?? 12,
        setupComplete: true,
        ...content,
      });
      onDone?.();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  async function importFile(file: File | undefined) {
    if (!file) return;
    try {
      await plans.importBackup(await readJsonFile(file), 'My plan');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const current = STEPS[step]!;
  const lead = step === 4 && a.history.some((h) => h.assumed) ? 'Untick anything you didn’t take.' : '';
  return (
    <main className="flex min-h-dvh flex-col items-center gap-6 px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-5 sm:pt-10">
      <div className="flex w-full max-w-2xl items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div aria-hidden className="flex size-7 items-center justify-center rounded-lg bg-ink text-[13px] font-bold text-white">
            P
          </div>
          <b className="text-[15px]">NUS PlannerProMax</b>
        </div>
        {onCancel && (
          <Button variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>

      <Card className="flex w-full max-w-2xl flex-col gap-5 p-4 sm:p-7">
        <div>
          <ol aria-label="Setup steps" className="m-0 mb-4 flex list-none gap-1.5 p-0">
            {STEPS.map((s, i) => (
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
            Step {step + 1} of {STEPS.length}
          </p>
          <h1 className="m-0 mt-1 text-2xl font-semibold tracking-tight">{step === 0 ? 'Plan your whole degree in one place' : current.title}</h1>
          {(step === 0 || current.lead || lead) && <p className="mb-0 mt-1.5 text-muted">{step === 0 ? 'A few questions, then your full plan.' : lead || current.lead}</p>}
        </div>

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
            {step === 4 && <StepHistory data={data} a={a} set={set} />}
            {step === 5 && draft && <StepPreview draft={draft} a={a} set={set} />}
          </>
        )}

        {error && (
          <p role="alert" className="m-0 text-[13px] font-semibold text-bad">
            {error}
          </p>
        )}

        <div className="sticky bottom-0 -mx-4 -mb-4 flex items-center justify-between gap-2 border-t border-line bg-surface px-4 py-3 sm:static sm:m-0 sm:p-0 sm:pt-4">
          {step === 0 ? (
            <Button asChild variant="ghost">
              <label className="cursor-pointer">
                <Upload aria-hidden /> Import a backup
                <input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => void importFile(e.target.files?.[0])} />
              </label>
            </Button>
          ) : (
            <Button variant="ghost" onClick={() => setStep(step - 1)}>
              <ArrowLeft aria-hidden /> Back
            </Button>
          )}
          {step < STEPS.length - 1 ? (
            <Button
              variant="primary"
              disabled={!canNext}
              onClick={() => {
                // Entering the history step: fill past semesters with the usual courses, once per set of answers.
                if (step + 1 === 4 && data) set((d) => fillAssumedHistory(data, d));
                setStep(step + 1);
              }}
            >
              {step === 1 || step === 3 || step === 4 ? 'Next' : 'Continue'} <ArrowRight aria-hidden />
            </Button>
          ) : (
            <Button variant="primary" disabled={!draft || busy} onClick={() => void create()}>
              {busy ? 'Creating...' : 'Create my plan'}
            </Button>
          )}
        </div>
      </Card>
      <p className="m-0 max-w-xl text-center text-xs text-muted">Unofficial. Confirm requirements on EduRec.</p>
    </main>
  );
}
