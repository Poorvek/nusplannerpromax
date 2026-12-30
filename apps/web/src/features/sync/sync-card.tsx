import type { Plan } from '@plannerpromax/domain';
import { Copy, Eye, EyeOff, Lock, RefreshCw, Smartphone, WifiOff } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { useNow } from '@/lib/hooks';
import { codeFromLink, useSyncState } from '@/lib/sync-state';
import { cn } from '@/lib/utils';
import { codeLink, showCode } from './code';
import { EnterCode } from './enter-code';
import { Qr } from './qr';
import { changeCode, deleteSynced, turnOff, turnOn, useSyncStatus } from './sync';

/** Stands in for the code while it is hidden, so the real one is not in the page at all. */
const HIDDEN = 'XXXXXXXXXXXXXXXX';

const FEATURES = [
  [RefreshCw, 'This plan, its timetable and your settings'],
  [Lock, 'Locked with your code. We can’t read it'],
  [Smartphone, 'Works offline, syncs later'],
] as const;

function ago(iso: string | undefined, now: Date): string {
  const minutes = iso ? Math.floor((now.getTime() - Date.parse(iso)) / 60_000) : 0;
  if (minutes < 1) return 'Synced just now';
  if (minutes < 60) return `Synced ${minutes} min ago`;
  return `Synced ${new Date(iso!).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`;
}

function OnOff({ on, disabled, onChange }: { on: boolean; disabled: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Sync this plan"
      disabled={disabled}
      onClick={onChange}
      className="relative -my-1 flex min-h-11 shrink-0 items-center disabled:opacity-60"
    >
      <span className={cn('relative block h-8.5 w-18.5 rounded-full transition-colors', on ? 'bg-good' : 'bg-line-strong')}>
        <span
          className={cn('absolute left-0.75 top-0.75 size-7 rounded-full bg-white shadow transition-transform duration-200 motion-reduce:transition-none', on && 'translate-x-10')}
        />
        <span className={cn('absolute inset-y-0 grid place-items-center text-xs font-bold tracking-wide', on ? 'left-0 right-8 text-surface' : 'left-8 right-0 text-ink')}>
          {on ? 'ON' : 'OFF'}
        </span>
      </span>
    </button>
  );
}

const Pill = ({ warn = false, children }: { warn?: boolean; children: ReactNode }) => (
  <span
    role="status"
    className={cn('inline-flex items-center gap-1.5 self-start rounded-full px-2.5 py-1 text-xs font-semibold', warn ? 'bg-warn-soft text-warn' : 'bg-good-soft text-good')}
  >
    {children}
  </span>
);

/** Sync for the open plan. Every plan has its own switch and code. `onJoined` runs once another device's plan is open here. */
export function SyncCard({ plan, onJoined }: { plan: Plan; onJoined: () => void }) {
  const state = useSyncState(plan.id);
  const status = useSyncStatus(plan.id);
  const now = useNow();
  const [entering, setEntering] = useState(() => codeFromLink() !== '');
  const [asking, setAsking] = useState<'code' | 'delete' | null>(null);
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (state === undefined) return null;
  const on = Boolean(state?.on);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await work();
      setAsking(null);
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  const problem = error && (
    <p role="alert" className="m-0 text-[13px] font-semibold text-bad">
      {error}
    </p>
  );

  if (entering)
    return (
      <Card aria-label="Sync devices">
        <EnterCode onBack={() => setEntering(false)} onDone={onJoined} />
      </Card>
    );

  if (asking)
    return (
      <Card aria-labelledby="sync-settings" className="flex flex-col gap-4">
        <CardTitle id="sync-settings">{asking === 'code' ? 'Make a new code?' : 'Delete synced data?'}</CardTitle>
        <div className="text-sm">
          <p className="m-0">{asking === 'code' ? `The old code for “${plan.name}” stops working.` : `“${plan.name}” stops syncing on all your devices.`}</p>
          {asking === 'code' && <p className="m-0">Your other devices need the new one.</p>}
          <p className="m-0">The plan stays on each of them.</p>
        </div>
        {problem}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant={asking === 'code' ? 'primary' : 'danger'} disabled={busy} onClick={() => void run(() => (asking === 'code' ? changeCode : deleteSynced)(plan.id))}>
            {asking === 'code' ? 'Make a new code' : 'Delete synced data'}
          </Button>
          <Button
            disabled={busy}
            onClick={() => {
              setAsking(null);
              setError('');
            }}
          >
            Cancel
          </Button>
        </div>
      </Card>
    );

  const header = (
    <div className="flex items-start justify-between gap-4">
      <div>
        <CardTitle id="sync-settings">Sync devices</CardTitle>
        <p className="m-0 text-[13px] text-muted">
          {on ? 'Syncing' : 'Keep'} <b className="text-ink">“{plan.name}”</b>
          {on ? ' only.' : ' the same on your laptop and phone.'}
        </p>
      </div>
      <OnOff on={on} disabled={busy} onChange={() => void run(() => (on ? turnOff : turnOn)(plan.id))} />
    </div>
  );

  if (!state || !on)
    return (
      <Card aria-labelledby="sync-settings" className="flex flex-col gap-4">
        {header}
        <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-3">
          {FEATURES.map(([Icon, text]) => (
            <li key={text} className="flex items-center gap-2.5 rounded-xl bg-canvas p-3 text-[13px] sm:flex-col sm:items-start sm:gap-1.5">
              <Icon className="size-4 shrink-0 text-accent" aria-hidden />
              {text}
            </li>
          ))}
        </ul>
        {problem}
        <Button className="sm:self-start" onClick={() => setEntering(true)}>
          <Smartphone aria-hidden /> I have a code
        </Button>
      </Card>
    );

  if (state.gone)
    return (
      <Card aria-labelledby="sync-settings" className="flex flex-col gap-4">
        {header}
        <Pill warn>Code no longer works</Pill>
        <div className="text-sm">
          <p className="m-0">It was replaced, deleted, or had no changes for a year.</p>
          <p className="m-0">Your plan here is safe.</p>
        </div>
        {problem}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="primary" disabled={busy} onClick={() => setEntering(true)}>
            Enter the new code
          </Button>
          <Button disabled={busy} onClick={() => void run(() => turnOn(plan.id))}>
            <RefreshCw aria-hidden /> Start a new code
          </Button>
        </div>
      </Card>
    );

  return (
    <Card aria-labelledby="sync-settings" className="flex flex-col gap-4">
      {header}
      {status.kind === 'offline' ? (
        <Pill warn>
          <WifiOff className="size-3.5" aria-hidden /> Waiting for internet
        </Pill>
      ) : status.kind === 'error' ? (
        <Pill warn>{status.message}</Pill>
      ) : (
        <Pill>
          <span aria-hidden className="size-1.5 rounded-full bg-current" />
          {status.kind === 'busy' ? 'Syncing...' : ago(state.at, now)}
        </Pill>
      )}
      <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
        <div data-secret className="w-42 shrink-0 overflow-hidden rounded-[14px] border border-line bg-white p-3">
          <div className={cn(!shown && 'blur-[9px]')}>
            <Qr text={codeLink(shown ? state.code : HIDDEN)} />
          </div>
        </div>
        <div className="flex min-w-0 flex-col items-center gap-3 sm:items-start">
          <div>
            <p className="m-0 text-[13px] text-muted">Your code</p>
            <p data-secret aria-hidden={!shown} className={cn('m-0 whitespace-nowrap font-mono text-xl font-semibold tracking-wide', !shown && 'select-none blur-[9px]')}>
              {showCode(shown ? state.code : HIDDEN)}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant={shown ? 'outline' : 'primary'} onClick={() => setShown(!shown)}>
              {shown ? <EyeOff aria-hidden /> : <Eye aria-hidden />} {shown ? 'Hide' : 'Show code'}
            </Button>
            <Button
              onClick={() =>
                void navigator.clipboard.writeText(showCode(state.code)).then(
                  () => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  },
                  () => setError('Could not copy the code.'),
                )
              }
            >
              <Copy aria-hidden /> {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <p className="m-0 text-[13px] text-muted">Scan or type it on your other device.</p>
        </div>
      </div>
      <div className="flex gap-2.5 rounded-xl bg-warn-soft px-3.5 py-3 text-[13px] text-warn">
        <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
        <div>
          <b>Treat it like a password.</b>
          <p className="m-0">Anyone with it can see this plan and its grades.</p>
          <p className="m-0">We can’t recover it if you lose it.</p>
        </div>
      </div>
      {problem}
      <div className="flex flex-col gap-2 border-t border-line pt-4 sm:flex-row">
        <Button disabled={busy} onClick={() => setAsking('code')}>
          <RefreshCw aria-hidden /> New code
        </Button>
        <Button variant="danger" disabled={busy} onClick={() => setAsking('delete')}>
          Delete synced data
        </Button>
      </div>
    </Card>
  );
}
