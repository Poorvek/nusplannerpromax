import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { ArrowUpRight, ChartNoAxesCombined, ChevronLeft, Inbox as InboxIcon, LayoutDashboard, LockKeyhole, MessageSquare, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ThemeMenu } from '@/components/theme-menu';
import '@/components/glass.css';
import './admin.css';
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

  if (state.view === 'loading')
    return (
      <main className="admin-shell flex min-h-dvh items-center justify-center">
        <AdminBackdrop />
        <p role="status" className="admin-panel p-6 text-muted">
          Opening your workspace…
        </p>
      </main>
    );
  if (state.view === 'sign-in') return <SignIn onDone={load} />;
  if (state.view === 'error')
    return (
      <main className="admin-shell flex min-h-dvh flex-col items-center justify-center gap-3 p-4">
        <AdminBackdrop />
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
    <main className="admin-shell flex min-h-dvh items-center justify-center p-5">
      <AdminBackdrop />
      <form onSubmit={(e) => void submit(e)} className="admin-panel flex w-full max-w-sm flex-col gap-5 p-8">
        <span className="admin-brand-icon size-11">
          <LockKeyhole aria-hidden className="size-5" />
        </span>
        <div>
          <p className="admin-eyebrow">PLANNERPROMAX / ADMIN</p>
          <h1 className="mb-2 mt-1 text-2xl font-semibold tracking-tight">Welcome back</h1>
          <p className="m-0 text-sm text-muted">Sign in to your analytics and feedback workspace.</p>
        </div>
        <Field label="Password">
          <Input type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {error && (
          <p role="alert" className="m-0 text-[13px] text-bad">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" disabled={busy || !password}>
          {busy ? 'Opening…' : 'Open workspace'}
        </Button>
        <p className="m-0 flex items-center justify-center gap-1.5 text-xs text-muted">
          <ShieldCheck aria-hidden className="size-3.5" /> Private admin access
        </p>
      </form>
      <div className="absolute right-5 top-5">
        <ThemeMenu />
      </div>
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
  const [query, setQuery] = useState('');
  const [reloading, setReloading] = useState(false);
  const open = reports.find((r) => r.id === id);
  const shown = visibleReports(reports, status, type, id).filter(
    (r) => r.id === id || `${r.message} ${r.email ?? ''} ${pageName(r.context.page)}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const reload = async () => {
    if (tab) {
      setRefresh((n) => n + 1);
      return;
    }
    setReloading(true);
    try {
      await onReload();
    } finally {
      setReloading(false);
    }
  };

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
    <main className="admin-shell flex h-dvh flex-col">
      <AdminBackdrop />
      <header className={cn('admin-header', open && 'max-md:hidden')}>
        <div className="admin-topbar">
          <Link to="/inbox" search={{}} className="admin-brand">
            <span className="admin-brand-icon">
              <LayoutDashboard aria-hidden className="size-5" />
            </span>
            <span>
              PlannerProMax<span className="admin-brand-subtitle">ADMIN WORKSPACE</span>
            </span>
          </Link>
          <nav aria-label="Inbox" className="admin-navigation">
            <InboxTab active={!tab} search={{}}>
              <MessageSquare aria-hidden className="size-4" />
              Feedback<span className="admin-nav-count">{reports.filter((r) => r.status === 'new').length}</span>
            </InboxTab>
            <InboxTab active={tab === 'analytics'} search={{ tab: 'analytics' }}>
              <ChartNoAxesCombined aria-hidden className="size-4" />
              Analytics
            </InboxTab>
          </nav>
          <div className="flex items-center gap-1.5">
            <ThemeMenu className="max-sm:hidden" />
            <Button variant="ghost" size="icon" aria-label="Refresh" disabled={reloading} onClick={() => void reload()}>
              <RefreshCw aria-hidden className={cn(reloading && 'animate-spin')} />
            </Button>
            <Button variant="ghost" onClick={() => void signOut().then(onSignedOut, (e: Error) => setError(e.message))}>
              Sign out
            </Button>
          </div>
        </div>
      </header>
      {!tab && (
        <div className={cn('admin-feedback-heading', open && 'max-md:hidden')}>
          <div className="admin-page-heading">
            <div>
              <p className="admin-eyebrow">LISTEN. REFINE. IMPROVE.</p>
              <h1>Feedback inbox</h1>
              <p>A closer connection to the students using your planner.</p>
            </div>
            <span className="admin-private">
              <ShieldCheck aria-hidden className="size-3.5" />
              Private workspace
            </span>
          </div>
          <div className="admin-feedback-tools">
            <div className="flex flex-wrap gap-x-6 gap-y-3">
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
            <label className="admin-search">
              <Search aria-hidden className="size-4 shrink-0 text-muted" />
              <input aria-label="Search feedback" type="search" placeholder="Search feedback…" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
          </div>
          {reports.length >= limit && <p className="m-0 mt-2 text-xs text-muted">Showing the newest {limit}. Older ones are in Supabase.</p>}
        </div>
      )}
      {error && (
        <p role="alert" className="m-0 border-b border-line px-4 py-2 text-[13px] text-bad md:px-5">
          {error}
        </p>
      )}

      {tab === 'analytics' && <AnalyticsView refresh={refresh} onSignedOut={onSignedOut} />}
      <div className={cn('admin-inbox-layout', tab && 'hidden')}>
        <section aria-label="Reports" className={cn('admin-panel admin-report-list', open && 'max-md:hidden')}>
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-muted">Feedback queue</h2>
            <span className="admin-nav-count">{shown.length}</span>
          </div>
          {shown.length === 0 ? (
            <div className="px-4 py-16 text-center">
              <p className="m-0 font-semibold">{query ? 'No matches found' : status === 'new' ? 'You’re all caught up' : `Nothing ${status}`}</p>
              <p className="mt-2 text-[13px] text-muted">{query ? 'Try a different search or filter.' : 'New feedback will appear here.'}</p>
            </div>
          ) : (
            <ul className="m-0 list-none p-0">
              {shown.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    aria-current={r.id === id || undefined}
                    onClick={() => void navigate({ search: { id: r.id }, replace: Boolean(open) })}
                    className={cn('admin-report-row', r.id === id ? 'admin-report-selected' : 'hover:bg-surface/60')}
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

        <section aria-label="Report" className={cn('admin-panel min-w-0 flex-1 overflow-y-auto', !open && 'max-md:hidden')}>
          {open ? (
            <ReportDetail
              key={open.id}
              onResolution={(note, revision) => onResolution(open.id, note, revision)}
              report={open}
              onClose={close}
              onMove={(next) => void move(open, next)}
            />
          ) : (
            <div className="flex h-full min-h-64 flex-col items-center justify-center p-8 text-center">
              <span className="admin-empty-icon">
                <InboxIcon aria-hidden className="size-7" />
              </span>
              <h2 className="mb-2 mt-5 text-lg font-semibold tracking-tight">Room for a better planner</h2>
              <p className="m-0 max-w-xs text-sm leading-relaxed text-muted">Select feedback to see the details, explore an attached plan and share a resolution.</p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function InboxTab({ active, search, children }: { active: boolean; search: { tab?: 'analytics' }; children: ReactNode }) {
  return (
    <Link to="/inbox" search={search} aria-current={active ? 'page' : undefined} className={cn('admin-nav-link', active ? 'admin-nav-active' : 'text-muted hover:text-ink')}>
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
    ['Version', context.version],
    ['Reply to', report.email],
  ];

  return (
    <article className="mx-auto flex max-w-3xl flex-col gap-6 p-5 pb-[max(24px,env(safe-area-inset-bottom))] lg:p-8">
      <Button variant="ghost" className="-ml-2 self-start text-accent md:hidden" onClick={onClose}>
        <ChevronLeft aria-hidden /> All feedback
      </Button>
      <div className="flex flex-wrap items-center gap-2">
        <Badge>{TYPE_LABEL[report.type]}</Badge>
        <span className={cn('admin-status', report.status === 'done' && 'text-good')}>
          <span aria-hidden className="size-1.5 rounded-full bg-current" />
          {STATUS_LABEL[report.status]}
        </span>
        <span className="text-xs text-muted">{fullTime(report.created_at)}</span>
      </div>
      <p className="m-0 whitespace-pre-wrap break-words text-[17px] font-medium leading-relaxed tracking-[-0.015em]">{report.message}</p>

      {report.screenshot_path && (
        <a href={screenshotUrl(report.screenshot_path)} target="_blank" rel="noreferrer" title="Open full size" className="self-start">
          <img
            src={screenshotUrl(report.screenshot_path)}
            alt="Screenshot from the report. Opens full size."
            className="max-h-[50vh] max-w-full rounded-[9px] border border-line"
          />
        </a>
      )}

      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 rounded-2xl border border-line bg-surface/40 p-5 text-[13px]">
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
              Open plan <ArrowUpRight aria-hidden className="size-3.5" />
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

function AdminBackdrop() {
  return <div aria-hidden className="admin-backdrop wallpaper" data-wallpaper="Lagoon" />;
}
