import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { ChevronLeft, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { ChipGroup } from '@/components/ui/pickers';
import type { FeedbackKind } from '@/features/feedback/feedback-store';
import { cn } from '@/lib/utils';
import { skipOwnVisits } from '@/lib/visits';
import { ResolutionEditor } from './resolution-editor';
import { AnalyticsView } from './analytics-view';
import {
  fullTime,
  InboxError,
  loadPlanCode,
  loadReports,
  pageName,
  saveStatus,
  screenshotUrl,
  signIn,
  signOut,
  STATUS_LABEL,
  TYPE_LABEL,
  visibleReports,
  when,
  type Report,
  type Status,
} from './inbox';

const STATUSES = Object.keys(STATUS_LABEL) as Status[];
const TYPES = Object.keys(TYPE_LABEL) as FeedbackKind[];

type State = { view: 'loading' } | { view: 'sign-in' } | { view: 'error'; error: string } | { view: 'ready'; reports: Report[]; limit: number };

/** The private feedback inbox at /inbox. Not linked from the app. */
export function InboxView() {
  const [state, setState] = useState<State>({ view: 'loading' });

  const load = useCallback(async () => {
    try {
      setState({ view: 'ready', ...(await loadReports()) });
      skipOwnVisits();
    } catch (e) {
      const { message, status } = e as InboxError;
      setState(status === 401 ? { view: 'sign-in' } : { view: 'error', error: message });
    }
  }, []);
  useEffect(() => void load(), [load]);

  if (state.view === 'loading') return <p className="p-8 text-muted">Opening the inbox...</p>;
  if (state.view === 'sign-in') return <SignIn onDone={load} />;
  if (state.view === 'error')
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-4">
        <p role="alert" className="m-0">
          {state.error}
        </p>
        <Button onClick={() => void load()}>Try again</Button>
      </main>
    );
  return (
    <Inbox
      reports={state.reports}
      limit={state.limit}
      onReload={load}
      onSignedOut={() => setState({ view: 'sign-in' })}
      onResolution={(id, note, revision) =>
        setState((s) =>
          s.view === 'ready'
            ? { ...s, reports: s.reports.map((r) => (r.id === id ? { ...r, context: { ...r.context, resolution_note: note, resolution_revision: revision } } : r)) }
            : s,
        )
      }
      onStatus={(id, status) => setState((s) => (s.view === 'ready' ? { ...s, reports: s.reports.map((r) => (r.id === id ? { ...r, status } : r)) } : s))}
    />
  );
}

function SignIn({ onDone }: { onDone: () => Promise<void> }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await signIn(password);
      await onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <form onSubmit={(e) => void submit(e)} className="flex w-full max-w-xs flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <h1 className="m-0 text-lg font-semibold">Feedback inbox</h1>
        <Field label="Password">
          <Input type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {error && (
          <p role="alert" className="m-0 text-[13px] text-bad">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" disabled={busy || !password}>
          {busy ? 'Opening...' : 'Open'}
        </Button>
      </form>
    </main>
  );
}

function Inbox({
  reports,
  limit,
  onReload,
  onSignedOut,
  onStatus,
  onResolution,
}: {
  reports: Report[];
  limit: number;
  onReload: () => Promise<void>;
  onSignedOut: () => void;
  onStatus: (id: string, status: Status) => void;
  onResolution: (id: string, note: string, revision: string) => void;
}) {
  const { id, tab } = useSearch({ from: '/inbox' });
  const navigate = useNavigate({ from: '/inbox' });
  const [status, setStatus] = useState<Status>('new');
  const [type, setType] = useState<FeedbackKind | 'all'>('all');
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const open = reports.find((r) => r.id === id);
  const shown = visibleReports(reports, status, type, id);

  const move = useCallback(
    async (report: Report, next: Status) => {
      setError('');
      onStatus(report.id, next);
      try {
        await saveStatus(report.id, next);
      } catch (e) {
        onStatus(report.id, report.status);
        if ((e as InboxError).status === 401) onSignedOut();
        else setError((e as Error).message);
      }
    },
    [onStatus, onSignedOut],
  );

  // Opening a new report marks it seen. Once per report, so a failed save doesn't repeat itself.
  useEffect(() => {
    if (open?.status === 'new') void move(open, 'seen');
  }, [open?.id]);

  const close = () => void navigate({ search: {}, replace: true });

  return (
    <main className="flex h-dvh flex-col">
      <header className={cn('flex flex-col gap-3 border-b border-line px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))] md:px-5', open && 'max-md:hidden')}>
        <div className="flex items-center gap-1">
          <h1 className="sr-only">Inbox</h1>
          <nav aria-label="Inbox" className="mr-auto flex gap-4">
            <InboxTab active={!tab} search={{}}>
              Feedback
            </InboxTab>
            <InboxTab active={tab === 'analytics'} search={{ tab: 'analytics' }}>
              Analytics
            </InboxTab>
          </nav>
          <Button variant="ghost" size="icon" aria-label="Refresh" onClick={() => (tab ? setRefresh((n) => n + 1) : void onReload())}>
            <RefreshCw aria-hidden />
          </Button>
          <Button variant="ghost" onClick={() => void signOut().then(onSignedOut, (e: Error) => setError(e.message))}>
            Sign out
          </Button>
        </div>
        <div className={cn('flex flex-wrap gap-x-6 gap-y-2', tab && 'hidden')}>
          <ChipGroup
            label="Status"
            size="sm"
            options={STATUSES.map((s) => ({ value: s, label: `${STATUS_LABEL[s]} ${reports.filter((r) => r.status === s).length}` }))}
            value={status}
            onChange={(s) => {
              setStatus(s);
              close();
            }}
          />
          <ChipGroup
            label="Type"
            size="sm"
            options={[{ value: 'all', label: 'All' }, ...TYPES.map((t) => ({ value: t, label: TYPE_LABEL[t] }))]}
            value={type}
            onChange={(t) => {
              setType(t);
              close();
            }}
          />
        </div>
        {!tab && reports.length >= limit && <p className="m-0 text-xs text-muted">Showing the newest {limit}. Older ones are in Supabase.</p>}
      </header>
      {error && (
        <p role="alert" className="m-0 border-b border-line px-4 py-2 text-[13px] text-bad md:px-5">
          {error}
        </p>
      )}

      {tab === 'analytics' && <AnalyticsView refresh={refresh} onSignedOut={onSignedOut} />}
      <div className={cn('flex min-h-0 flex-1', tab && 'hidden')}>
        <section aria-label="Reports" className={cn('w-full overflow-y-auto bg-surface md:w-[340px] md:shrink-0 md:border-r md:border-line', open && 'max-md:hidden')}>
          {shown.length === 0 ? (
            <div className="px-4 py-16 text-center">
              <p className="m-0 font-semibold">{status === 'new' ? 'Nothing new' : `Nothing ${status}`}</p>
              {status === 'new' && <p className="m-0 text-[13px] text-muted">New reports show up here.</p>}
            </div>
          ) : (
            <ul className="m-0 list-none p-0">
              {shown.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    aria-current={r.id === id || undefined}
                    onClick={() => void navigate({ search: { id: r.id }, replace: Boolean(open) })}
                    className={cn(
                      'flex w-full flex-col gap-1 border-b border-line px-4 py-3 text-left transition-colors',
                      r.id === id ? 'bg-accent-soft shadow-[inset_3px_0_var(--color-accent)]' : 'hover:bg-canvas',
                    )}
                  >
                    <span className="flex w-full items-center gap-2">
                      {r.status === 'new' && <span className="size-2 shrink-0 rounded-full bg-accent" aria-hidden />}
                      <Badge>{TYPE_LABEL[r.type]}</Badge>
                      <span className="ml-auto text-xs text-muted">{when(r.created_at)}</span>
                    </span>
                    <span className="line-clamp-2 break-words text-[13px]">{r.message}</span>
                    <span className="text-xs text-muted">
                      {pageName(r.context.page)}
                      {r.screenshot_path && ' · Screenshot'}
                      {r.has_plan && ' · Plan attached'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label="Report" className={cn('min-w-0 flex-1 overflow-y-auto', !open && 'max-md:hidden')}>
          {open ? (
            <ReportDetail
              key={open.id}
              onResolution={(note, revision) => onResolution(open.id, note, revision)}
              report={open}
              onClose={close}
              onMove={(next) => void move(open, next)}
            />
          ) : (
            shown.length > 0 && <p className="m-0 px-4 py-16 text-center text-muted">Pick a report to read it.</p>
          )}
        </section>
      </div>
    </main>
  );
}

function InboxTab({ active, search, children }: { active: boolean; search: { tab?: 'analytics' }; children: string }) {
  return (
    <Link
      to="/inbox"
      search={search}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex min-h-11 items-center border-b-2 text-base font-semibold no-underline',
        active ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink',
      )}
    >
      {children}
    </Link>
  );
}

function ReportDetail({
  report,
  onClose,
  onMove,
  onResolution,
}: {
  onResolution: (note: string, revision: string) => void;
  report: Report;
  onClose: () => void;
  onMove: (next: Status) => void;
}) {
  const { context } = report;
  const degree = useDegreeName(context.degree);
  const planCode = usePlanCode(report);
  const facts: [string, string | null | undefined][] = [
    ['Page', pageName(context.page)],
    ['Degree', [degree, context.intake].filter(Boolean).join(', ')],
    ['Device', [context.browser, context.screen].filter(Boolean).join(', ')],
    ['Version', context.version?.slice(0, 7)],
    ['Reply to', report.email],
  ];

  return (
    <article className="flex max-w-3xl flex-col gap-4 p-4 pb-[max(24px,env(safe-area-inset-bottom))] md:p-6">
      <Button variant="ghost" className="-ml-2 self-start text-accent md:hidden" onClick={onClose}>
        <ChevronLeft aria-hidden /> All feedback
      </Button>
      <div className="flex items-center gap-2">
        <Badge>{TYPE_LABEL[report.type]}</Badge>
        <span className="text-xs text-muted">{fullTime(report.created_at)}</span>
      </div>
      <p className="m-0 whitespace-pre-wrap break-words text-[15px]">{report.message}</p>

      {report.screenshot_path && (
        <a href={screenshotUrl(report.screenshot_path)} target="_blank" rel="noreferrer" title="Open full size" className="self-start">
          <img
            src={screenshotUrl(report.screenshot_path)}
            alt="Screenshot from the report. Opens full size."
            className="max-h-[50vh] max-w-full rounded-[9px] border border-line"
          />
        </a>
      )}

      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px]">
        {facts.map(
          ([label, value]) =>
            value && (
              <div key={label} className="contents">
                <dt className="text-muted">{label}</dt>
                <dd className="m-0 min-w-0 break-words">{value}</dd>
              </div>
            ),
        )}
      </dl>

      <ResolutionEditor report={report} onSaved={onResolution} />
      <div className="flex flex-wrap gap-2">
        {report.status === 'done' ? (
          <Button onClick={() => onMove('seen')}>Undo done</Button>
        ) : (
          <Button variant="primary" onClick={() => onMove('done')}>
            Mark done
          </Button>
        )}
        {planCode && (
          <Button asChild>
            <a href={`/share#${planCode}`} target="_blank" rel="noreferrer">
              Open plan
            </a>
          </Button>
        )}
        {report.email && (
          <Button asChild>
            <a href={`mailto:${encodeURIComponent(report.email)}?subject=${encodeURIComponent('Your NUS PlannerProMax feedback')}`}>Reply by email</a>
          </Button>
        )}
      </div>
      {planCode === null && (
        <p role="alert" className="m-0 text-[13px] text-bad">
          Could not load their plan.
        </p>
      )}
    </article>
  );
}

/** The attached plan's share code. Undefined while loading or when there is none, null when it fails. */
function usePlanCode(report: Report) {
  const [code, setCode] = useState<string | null>();
  useEffect(() => {
    if (!report.has_plan) return;
    let live = true;
    loadPlanCode(report.id).then(
      (c) => live && setCode(c),
      () => live && setCode(null),
    );
    return () => {
      live = false;
    };
  }, [report.id, report.has_plan]);
  return code;
}

/** Reports carry the degree's id. Shows its name once the catalogue has loaded. */
function useDegreeName(id: string | undefined) {
  const [name, setName] = useState<string>();
  useEffect(() => {
    let live = true;
    void import('../../../../../config/catalogue.json').then(({ default: c }) => {
      const found = c.faculties.flatMap((f) => f.degrees as { id: string; name: string }[]).find((d) => d.id === id);
      if (live) setName(found?.name);
    });
    return () => {
      live = false;
    };
  }, [id]);
  if (!id || id === 'none') return '';
  return id === 'custom' ? 'Custom degree' : (name ?? id);
}
