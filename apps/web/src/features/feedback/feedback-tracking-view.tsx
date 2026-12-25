import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { validTrackingToken } from './tracking-link';

type Update = { status: 'new' | 'seen' | 'done'; submittedAt: string; resolutionNote: string };
const LABELS = { new: 'Received', seen: 'Seen', done: 'Resolved' };

export function FeedbackTrackingView() {
  const [token, setToken] = useState(() => window.location.hash.slice(1));
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ loading?: boolean; error?: string; update?: Update }>({ loading: true });
  useEffect(() => {
    // this page is unlisted and does not record app visits
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.append(meta);
    const changed = () => setToken(window.location.hash.slice(1));
    window.addEventListener('hashchange', changed);
    return () => {
      meta.remove();
      window.removeEventListener('hashchange', changed);
    };
  }, []);
  useEffect(() => {
    if (!validTrackingToken(token)) {
      setState({ error: 'This tracking link is invalid or incomplete. Use the full private link you saved after sending feedback.' });
      return;
    }
    const controller = new AbortController();
    setState({ loading: true });
    async function load() {
      try {
        const res = await fetch('/api/feedback-status', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token }),
          cache: 'no-store',
          signal: controller.signal,
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || 'Could not load this update. Please try again.');
        if (!Object.hasOwn(LABELS, body.status) || typeof body.resolutionNote !== 'string' || typeof body.submittedAt !== 'string')
          throw new Error('Could not load this update. Please try again.');
        if (!controller.signal.aborted) setState({ update: body });
      } catch (error) {
        if (!controller.signal.aborted) setState({ error: error instanceof Error ? error.message : 'Could not connect. Please try again.' });
      }
    }
    void load();
    return () => controller.abort();
  }, [token, attempt]);
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 px-4 py-10">
      <p className="m-0 text-sm font-semibold text-muted">NUS PlannerProMax</p>
      <h1 className="m-0 text-2xl font-semibold">Your feedback</h1>
      {state.loading && <p role="status">Checking for updates…</p>}
      {state.error && <p role="alert">{state.error}</p>}
      {state.update && (
        <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5" aria-label="Feedback update">
          <h2 className="m-0 text-lg font-semibold">{LABELS[state.update.status]}</h2>
          <p className="m-0 text-xs text-muted">Submitted {new Date(state.update.submittedAt).toLocaleString()}</p>
          <h3 className="m-0 text-sm font-semibold">Resolution note</h3>
          <p className="m-0 whitespace-pre-wrap break-words">
            {state.update.resolutionNote ||
              (state.update.status === 'done' ? 'Marked resolved. No resolution note has been added yet.' : 'No update yet. Please check back later.')}
          </p>
        </section>
      )}
      {validTrackingToken(token) && (
        <Button className="self-start" disabled={state.loading} onClick={() => setAttempt((n) => n + 1)}>
          Refresh status
        </Button>
      )}
      <p className="m-0 text-xs text-muted">Keep this link private. It gives access to the status and note for this report.</p>
      <a href="/" className="text-sm text-accent">
        Open planner
      </a>
    </main>
  );
}
