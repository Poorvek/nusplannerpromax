import type { Plan } from '@plannerpromax/domain';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { useRouterState } from '@tanstack/react-router';
import { Camera, CheckCircle2, ImagePlus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { ChipGroup } from '@/components/ui/pickers';
import { cn } from '@/lib/utils';
import { capturePage, shrinkImage } from './capture';
import { closeFeedback, donePicking, EMPTY_DRAFT, keptForm, loadDraft, pickPage, saveDraft, useFeedbackView, type Draft, type FeedbackKind, type Shot } from './feedback-store';
import { sendFeedback } from './send';

const TYPES: { value: FeedbackKind; label: string }[] = [
  { value: 'bug', label: 'Bug' },
  { value: 'idea', label: 'Idea' },
  { value: 'data', label: 'Data is wrong' },
  { value: 'other', label: 'Other' },
];

const PLACEHOLDER: Record<FeedbackKind, string> = {
  bug: 'What happened? What did you expect?',
  idea: 'What would make the planner better?',
  data: 'Which course or requirement looks wrong?',
  other: 'Tell us anything.',
};

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

/** The feedback form. A centred dialog on desktop, a bottom sheet on phones. Opened with openFeedback(). */
export function FeedbackSheet({ plan }: { plan: Plan }) {
  const view = useFeedbackView();
  const open = view === 'form';
  if (view === 'picking') return <PickPageBar />;
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => !next && closeFeedback()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay data-feedback-ui className="fixed inset-0 z-40 bg-black/50 data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
        <DialogPrimitive.Content
          data-feedback-ui
          aria-describedby={undefined}
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col gap-3.5 overflow-y-auto rounded-t-[var(--radius-card)] border-t border-line bg-surface p-4 pb-[max(16px,env(safe-area-inset-bottom))] shadow-xl outline-none',
            'data-[state=closed]:animate-sheet-down data-[state=open]:animate-sheet-up',
            'sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-[10vh] sm:max-h-[84dvh] sm:w-[min(480px,calc(100vw-32px))] sm:-translate-x-1/2 sm:rounded-[var(--radius-card)] sm:border sm:p-5',
            'sm:data-[state=closed]:animate-dialog-out sm:data-[state=open]:animate-dialog-in',
          )}
        >
          {open && <FeedbackForm plan={plan} />}
          <DialogPrimitive.Close className="absolute right-2 top-2 flex size-10 items-center justify-center rounded-md text-muted hover:bg-canvas" aria-label="Close">
            <X className="size-4" />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** Shown while the student goes to the page they mean. Left out of the picture itself. */
function PickPageBar() {
  const page = useRouterState({ select: (s) => s.location.pathname });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function take() {
    setBusy(true);
    setError('');
    try {
      donePicking(await capturePage(page));
    } catch {
      setError('Could not take a screenshot.');
      setBusy(false);
    }
  }

  return (
    <aside
      data-feedback-ui
      aria-label="Screenshot for feedback"
      // Keeps an open course sheet open, so it can be in the picture too.
      onPointerDown={(e) => e.stopPropagation()}
      className="pointer-events-auto fixed inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-[60] mx-auto flex max-w-md animate-sheet-up flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-xl md:bottom-6"
    >
      <p role={error ? 'alert' : 'status'} className={cn('m-0 text-sm font-medium', error && 'text-bad')}>
        {error || 'Go to the page you want to show.'}
      </p>
      <div className="flex gap-2">
        <Button variant="primary" disabled={busy} onClick={() => void take()}>
          <Camera aria-hidden /> {busy ? 'Taking screenshot...' : 'Take screenshot'}
        </Button>
        <Button variant="ghost" disabled={busy} onClick={() => donePicking(null)}>
          Cancel
        </Button>
      </div>
    </aside>
  );
}

function FeedbackForm({ plan }: { plan: Plan }) {
  const page = useRouterState({ select: (s) => s.location.pathname });
  const online = useOnline();
  const [draft, setDraft] = useState<Draft>(loadDraft);
  const [shot, setShot] = useState<Shot | null>(() => keptForm().shot);
  const [showGrades, setShowGrades] = useState(false);
  const [attachPlan, setAttachPlan] = useState(() => keptForm().attachPlan ?? draft.type === 'data');
  const [busy, setBusy] = useState<null | 'shot' | 'send'>(null);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const update = (patch: Partial<Draft>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    saveDraft(next);
  };

  // Settings is where phones open this form, so it is rarely the page they mean.
  const fromSettings = page.startsWith('/settings');
  const shotSrc = shot && (shot.from === 'upload' ? shot.src : showGrades ? shot.clear : shot.blurred);

  async function takeShot() {
    setShowGrades(false);
    if (fromSettings) return pickPage(attachPlan);
    setBusy('shot');
    setError('');
    try {
      setShot(await capturePage(page));
    } catch {
      setError('Could not take a screenshot. Try uploading one.');
    }
    setBusy(null);
  }

  async function upload(file: File | undefined) {
    if (!file) return;
    setError('');
    try {
      setShot({ src: await shrinkImage(file), from: 'upload' });
    } catch {
      setError('Could not read that image.');
    }
  }

  async function send() {
    setBusy('send');
    setError('');
    const result = await sendFeedback(plan, shot?.from === 'page' ? shot.page : page, { ...draft, screenshot: shotSrc, attachPlan });
    setBusy(null);
    if (!result.ok) return setError(result.error);
    saveDraft(null);
    setDraft(EMPTY_DRAFT);
    setSent(true);
  }

  if (sent) {
    return (
      <div className="flex flex-col items-center gap-1 py-6 text-center">
        <CheckCircle2 className="mb-1 size-7 text-good" aria-hidden />
        <DialogPrimitive.Title className="m-0 text-base font-semibold">Thanks, we got it.</DialogPrimitive.Title>
        <p className="m-0 text-[13px] text-muted">We read every message.</p>
        <DialogPrimitive.Close asChild>
          <Button className="mt-4">Close</Button>
        </DialogPrimitive.Close>
      </div>
    );
  }

  const canSend = online && draft.message.trim().length > 0 && busy === null;

  return (
    <>
      <DialogPrimitive.Title className="m-0 pr-10 text-lg font-semibold">Send feedback</DialogPrimitive.Title>

      <ChipGroup
        label="Feedback type"
        size="sm"
        options={TYPES}
        value={draft.type}
        onChange={(type) => {
          update({ type });
          if (type === 'data') setAttachPlan(true);
        }}
      />

      <label className="flex flex-col gap-1.5">
        <span className="sr-only">Message</span>
        <textarea
          value={draft.message}
          onChange={(e) => update({ message: e.target.value.slice(0, 4000) })}
          placeholder={PLACEHOLDER[draft.type]}
          rows={4}
          className="min-h-24 w-full resize-y rounded-[9px] border border-line-strong bg-surface px-3 py-2 text-base text-ink placeholder:text-muted sm:text-sm"
        />
      </label>

      {shot && shotSrc ? (
        <div className="flex flex-col gap-2 rounded-[9px] border border-line bg-surface-alt p-2">
          <div className="flex items-center gap-3">
            <img src={shotSrc} alt="Screenshot to send" className="h-14 w-24 shrink-0 rounded-md border border-line object-cover object-top" />
            <div className="min-w-0 flex-1 text-[13px]">
              <p className="m-0">{shot.from === 'page' ? 'Screenshot of the page' : 'Your image'}</p>
              {shot.from === 'page' && <p className="m-0 text-xs text-muted">{showGrades ? 'Grades are shown.' : 'Grades are blurred.'}</p>}
            </div>
            <Button variant="ghost" onClick={() => setShot(null)}>
              Remove
            </Button>
          </div>
          {shot.from === 'page' && (
            <label className="flex items-center gap-2 px-1 text-[13px]">
              <input
                type="checkbox"
                className="size-4 accent-[var(--color-accent)]"
                checked={showGrades}
                disabled={busy !== null}
                onChange={(e) => setShowGrades(e.target.checked)}
              />
              Show my grades in the screenshot
            </label>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void takeShot()} disabled={busy !== null}>
            <Camera aria-hidden /> {busy === 'shot' ? 'Taking screenshot...' : fromSettings ? 'Screenshot a page' : 'Screenshot this page'}
          </Button>
          <Button asChild>
            <label className="cursor-pointer">
              <ImagePlus aria-hidden /> Upload image
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => void upload(e.target.files?.[0])} />
            </label>
          </Button>
        </div>
      )}

      <label className="flex items-start gap-2 text-[13px]">
        <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-accent)]" checked={attachPlan} onChange={(e) => setAttachPlan(e.target.checked)} />
        <span>
          Attach my plan, without grades
          <span className="block text-xs text-muted">Helps us check "Data is wrong".</span>
        </span>
      </label>

      <label className="flex flex-col gap-1.5 text-[13px] font-medium">
        Email, if you want a reply
        <Input type="email" autoComplete="email" value={draft.email} onChange={(e) => update({ email: e.target.value })} placeholder="Optional" />
      </label>

      <div className="rounded-[9px] border border-line bg-surface-alt px-3 py-2 text-xs text-muted">
        <p className="m-0 font-semibold text-ink">We'll send</p>
        <p className="m-0">Your message and anything you added above.</p>
        <p className="m-0">App version, page, browser and screen size.</p>
        <p className="m-0">Your degree and intake.</p>
      </div>

      {!online && (
        <p role="status" className="m-0 text-[13px]">
          You're offline.
          <span className="block text-muted">Your draft is kept. Send it when you're back online.</span>
        </p>
      )}
      {error && (
        <p role="alert" className="m-0 text-[13px] text-bad">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <DialogPrimitive.Close asChild>
          <Button variant="ghost">Cancel</Button>
        </DialogPrimitive.Close>
        <Button variant="primary" disabled={!canSend} onClick={() => void send()}>
          {busy === 'send' ? 'Sending...' : 'Send'}
        </Button>
      </div>
    </>
  );
}
