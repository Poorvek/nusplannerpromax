import type { CheckStatus } from '@plannerpromax/curriculum';
import { BadgeCheck, ExternalLink, TriangleAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

/** How far the app's rules for a programme are checked against NUS, with the official page to confirm. */
export function CheckBadge({ status, label, href }: { status: CheckStatus; label: string; href?: string }) {
  return (
    <div className="flex flex-col gap-1 text-[13px]">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={status.checked ? 'good' : 'warn'}>
          {status.checked ? <BadgeCheck className="size-3.5" aria-hidden /> : <TriangleAlert className="size-3.5" aria-hidden />}
          {status.checked ? `Checked for ${label}` : 'Partly checked'}
        </Badge>
        {href && (
          <a href={href} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-1 text-accent">
            NUS page <ExternalLink className="size-3" aria-hidden />
          </a>
        )}
      </div>
      {!status.checked && <p className="m-0 whitespace-pre-line text-muted">{[...status.gaps, 'Confirm on the NUS page.'].join('\n')}</p>}
    </div>
  );
}
