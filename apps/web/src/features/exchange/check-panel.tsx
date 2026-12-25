import { semesterExchangeSummary, type CourseFacts } from '@plannerpromax/domain';
import { AlertTriangle, Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { usePlan } from '@/lib/plan-context';
import { cn } from '@/lib/utils';
import { exchangeCheck, fullSemester, sepTable, STATUS_LABELS, STATUSES, USUAL_LOAD } from './exchange-check';
import { categoryLabel } from './mapped-course-row';
import type { useExchangeMapping } from './use-exchange-mapping';

const fmt = (n: number) => String(Math.round(n * 100) / 100);
const BAR = { approved: 'bg-good', submitted: 'bg-accent', draft: 'bg-accent/30', rejected: 'bg-bad' } as const;

/** Right column: units against the usual load, problems to fix, and what the units count towards. */
export function CheckPanel({
  sem,
  mapping,
  facts,
  className,
}: {
  sem: string;
  mapping: ReturnType<typeof useExchangeMapping>;
  facts: (code: string) => CourseFacts | undefined;
  className?: string;
}) {
  const { plan } = usePlan();
  const [copied, setCopied] = useState(false);
  const { credit, unitLabel } = mapping.rateFor(sem);
  const rows = plan.modules.filter((m) => m.sem === sem && m.exchange);
  const check = exchangeCheck(plan, sem, {
    label: mapping.label,
    countsAs: (c) => mapping.names?.[c] ?? categoryLabel(c),
    programmes: mapping.programmes,
    facts,
  });
  const summary = semesterExchangeSummary(plan, sem, credit);
  const warnings = [
    ...check.warnings,
    ...(summary.mismatch && summary.converted ? [`Host credits convert to ${fmt(summary.converted.rounded)}u, not ${fmt(summary.comparedUnits)}u.`] : []),
    ...(summary.missingCredits > 0 ? [`${summary.missingCredits} without host credits.`] : []),
  ];
  const scale = Math.max(fullSemester(plan, sem) ? USUAL_LOAD : 1, check.mapped);
  const pct = (n: number) => `${(n / scale) * 100}%`;

  async function copy() {
    await navigator.clipboard.writeText(sepTable(rows, unitLabel));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Card aria-labelledby="check-title" className={cn('flex flex-col gap-3 p-4 xl:sticky xl:top-5', className)}>
      <CardTitle id="check-title">Check</CardTitle>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between text-[13px]">
          <span>Units planned</span>
          <b>
            {fmt(check.mapped)}
            {fullSemester(plan, sem) && ` / ${USUAL_LOAD}`}u
          </b>
        </div>
        <div aria-hidden className="flex h-2 overflow-hidden rounded-full bg-line">
          {(['approved', 'submitted', 'draft'] as const).map((s) => (
            <div key={s} className={cn('transition-[width] duration-500 ease-out', BAR[s])} style={{ width: pct(check.units[s]) }} />
          ))}
        </div>
        <ul aria-label="Mappings by status" className="m-0 flex list-none flex-col gap-0.5 p-0 text-xs text-muted">
          {STATUSES.filter((s) => check.counts[s] > 0).map((s) => (
            <li key={s} className="flex items-center gap-1.5">
              <span aria-hidden className={cn('size-2 rounded-full', BAR[s])} />
              <span className="flex-1">
                {check.counts[s]} {STATUS_LABELS[s].toLowerCase()}
              </span>
              <span>{fmt(check.units[s])}u</span>
            </li>
          ))}
        </ul>
        {summary.converted && (
          <p className="m-0 text-xs text-muted">
            {fmt(summary.hostCredits)} {unitLabel} = {fmt(summary.converted.rounded)}u at NUS
          </p>
        )}
        {summary.converted &&
          summary.shared.map((name) => (
            <p key={name} className="m-0 text-xs text-muted">
              {name} is counted once.
            </p>
          ))}
      </div>

      {warnings.length > 0 ? (
        <ul aria-label="Warnings" className="m-0 flex list-none flex-col gap-1 p-0">
          {warnings.map((w) => (
            <li key={w} className="flex items-start gap-2 rounded-[10px] bg-warn-soft px-2.5 py-2 text-[13px] text-warn">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>{w}</span>
            </li>
          ))}
        </ul>
      ) : (
        rows.length > 0 && (
          <p className="m-0 flex items-center gap-1.5 text-[13px] text-good">
            <Check className="size-3.5" aria-hidden /> No problems found.
          </p>
        )
      )}

      {check.towards.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="m-0 text-xs text-muted">Counts towards</p>
          <ul aria-label="Counts towards" className="m-0 flex list-none flex-col gap-0.5 p-0 text-[13px]">
            {check.towards.map((t) => (
              <li key={t.label} className="flex justify-between gap-2">
                <span className="min-w-0 truncate">{t.label}</span>
                <span className="shrink-0 font-medium">{fmt(t.units)}u</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Button disabled={!rows.length} onClick={() => void copy()}>
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />} {copied ? 'Copied' : 'Copy for the SEP form'}
      </Button>
    </Card>
  );
}
