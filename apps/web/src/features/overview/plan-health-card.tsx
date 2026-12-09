import type { PlanHealth } from '@plannerpromax/domain';
import { CheckCircle2 } from 'lucide-react';
import { Card, CardTitle } from '@/components/ui/card';
import { FixButton } from '@/features/plan/plan-items';
import { cn } from '@/lib/utils';

const R = 26;
const C = 2 * Math.PI * R;

export function PlanHealthCard({ health }: { health: PlanHealth }) {
  const tone = health.score >= 80 ? 'text-good' : health.score >= 50 ? 'text-warn' : 'text-bad';
  return (
    <Card aria-labelledby="health-title" className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-4">
        <div className={cn('relative size-16 shrink-0', tone)} role="img" aria-label={`Plan health ${health.score} out of 100`}>
          <svg viewBox="0 0 64 64" className="size-full -rotate-90" aria-hidden>
            <circle cx="32" cy="32" r={R} fill="none" strokeWidth="6" className="stroke-line" />
            <circle cx="32" cy="32" r={R} fill="none" strokeWidth="6" strokeLinecap="round" stroke="currentColor" strokeDasharray={C} strokeDashoffset={C * (1 - health.score / 100)} />
          </svg>
          <b className="absolute inset-0 grid place-items-center text-lg text-ink">{health.score}</b>
        </div>
        <div>
          <CardTitle id="health-title">Plan health</CardTitle>
          <p className="m-0 mt-0.5 text-[13px] text-muted">{health.fixes.length === 0 ? 'Nothing to fix.' : 'Top fixes'}</p>
        </div>
      </div>
      {health.fixes.length === 0 ? (
        <p className="m-0 flex items-center gap-2 text-[13px] text-good">
          <CheckCircle2 className="size-4" aria-hidden /> Your plan looks good.
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {health.fixes.map((f) => (
            <li key={f.label} className="flex min-h-11 items-center gap-2.5 border-t border-line py-1.5 text-[13px]">
              <span className="min-w-0 flex-1">
                <b className="block">{f.label}</b>
                <span className="text-muted">{f.why}</span>
              </span>
              <FixButton item={{ href: f.href, text: f.label }} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
