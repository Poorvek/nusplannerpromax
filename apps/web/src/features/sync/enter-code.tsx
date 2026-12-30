import { ArrowLeft, ArrowRight, Check, QrCode } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { codeFromLink, forgetLinkCode } from '@/lib/sync-state';
import { CODE_LENGTH, readCode } from './code';
import { CodeInput } from './code-input';
import { canScan, Scanner } from './scanner';
import { findCode, join, type Found } from './sync';

const edited = (iso: string) => {
  const at = new Date(iso);
  const today = at.toDateString() === new Date().toDateString();
  return `Edited ${today ? `today, ${at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : at.toLocaleDateString([], { day: 'numeric', month: 'short' })}`;
};

/** Type or scan a code, see what it holds, then bring it in. Used by setup and Settings. */
export function EnterCode({ setup = false, onBack, onDone }: { setup?: boolean; onBack: () => void; onDone: () => void }) {
  // A code from a scanned link is filled in but not used until the student says so: anyone can send a link.
  const [code, setCode] = useState(() => readCode(codeFromLink()));
  const [found, setFound] = useState<Found | null>(null);
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const Title = setup ? 'h1' : 'h2';
  const title = setup ? 'm-0 text-[26px] font-semibold leading-tight tracking-tight' : 'm-0 text-lg font-semibold tracking-tight';

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }
  const look = (value: string) => run(async () => setFound(await findCode(value)));
  const accept = () =>
    run(async () => {
      // Before joining: that switches plans, and the new page would open this again.
      forgetLinkCode();
      await join(found!);
      onDone();
    });
  const back = () => {
    forgetLinkCode();
    onBack();
  };

  const problem = error && (
    <p role="alert" className="m-0 text-[13px] font-semibold text-bad">
      {error}
    </p>
  );

  if (found)
    return (
      <div className="flex flex-col gap-4">
        <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-good-soft px-2.5 py-1 text-xs font-semibold text-good">
          <Check className="size-3.5" aria-hidden /> Code accepted
        </span>
        <Title className={title}>{setup ? 'Welcome back' : 'Found your plan'}</Title>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {[
            [found.doc.plan.id, found.doc.plan.name, edited(found.doc.plan.updatedAt)],
            ['settings', 'Your theme and settings', ''],
          ].map(([id, name, note]) => (
            <li key={id} className="flex items-center gap-3 rounded-xl border border-line px-3.5 py-3">
              <Check className="size-4 shrink-0 text-good" aria-hidden />
              <span className="min-w-0">
                <b className="block truncate text-sm">{name}</b>
                {note && <span className="text-[13px] text-muted">{note}</span>}
              </span>
            </li>
          ))}
        </ul>
        {!setup && (
          <div className="text-[13px] text-muted">
            <p className="m-0">This opens it here. Your other plans stay, and don’t sync.</p>
            <p className="m-0">Only continue if this code is yours.</p>
          </div>
        )}
        {problem}
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" className="-ml-3.5" disabled={busy} onClick={() => setFound(null)}>
            <ArrowLeft aria-hidden /> Back
          </Button>
          <Button variant="primary" size={setup ? 'lg' : 'default'} disabled={busy} onClick={() => void accept()}>
            {busy ? 'Opening...' : 'Open my plan'} <ArrowRight aria-hidden />
          </Button>
        </div>
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Title className={title}>Enter your code</Title>
        <p className="m-0 mt-1 text-[13px] text-muted">On your other device: Settings, then Backup and app.</p>
      </div>
      <CodeInput
        value={code}
        onChange={(value) => {
          setCode(value);
          setError('');
        }}
        onEnter={() => void look(code)}
      />
      {problem}
      {canScan() && (
        <Button className="sm:self-start" onClick={() => setScanning(true)}>
          <QrCode aria-hidden /> Scan QR code
        </Button>
      )}
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" className="-ml-3.5" onClick={back}>
          <ArrowLeft aria-hidden /> Back
        </Button>
        <Button variant="primary" size={setup ? 'lg' : 'default'} disabled={busy || code.length < CODE_LENGTH} onClick={() => void look(code)}>
          {busy ? 'Looking...' : 'Get my plan'}
        </Button>
      </div>
      {scanning && (
        <Scanner
          onClose={() => setScanning(false)}
          onCode={(value) => {
            setScanning(false);
            setCode(value);
            void look(value);
          }}
        />
      )}
    </div>
  );
}
