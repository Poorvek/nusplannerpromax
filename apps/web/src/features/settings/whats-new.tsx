import { useRouterState } from '@tanstack/react-router';
import { ChevronDown } from 'lucide-react';
import { useEffect } from 'react';
import { Card, CardTitle } from '@/components/ui/card';
import { db } from '@/lib/db';
import { useLandOn } from '@/lib/hooks';
import { RELEASES, RELEASE_NOTICE_ID } from './releases';

export { RELEASES } from './releases';

export function WhatsNew() {
  const hash = useRouterState({ select: (s) => s.location.hash });
  useLandOn(hash === 'whats-new' ? 'whats-new' : '');
  useEffect(() => {
    void db.meta.put({ key: 'releaseNoticeSeen', value: RELEASE_NOTICE_ID });
  }, []);

  return (
    <Card aria-labelledby="whats-new" className="flex flex-col gap-1">
      <CardTitle id="whats-new" tabIndex={-1}>
        What’s new
      </CardTitle>
      {RELEASES.map(({ version, date, changes }, i) => (
        <details key={version} open={i === 0} className="group border-line not-last:border-b">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 text-sm [&::-webkit-details-marker]:hidden">
            <b className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs text-accent">{version}</b>
            <span className="flex-1 text-[13px] text-muted">{date}</span>
            <ChevronDown className="size-4 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
          </summary>
          <ul className="m-0 mb-3 list-disc space-y-1 pl-5 text-[13px] marker:text-accent">
            {changes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </details>
      ))}
    </Card>
  );
}
