import { ChevronDown } from 'lucide-react';
import { Card, CardTitle } from '@/components/ui/card';

/**
 * What students see, newest first. Rules, checked by whats-new.test.ts:
 * - One entry per feature version (2.2). Small releases (2.2.1, 2.2.2) add to it or say nothing; they never get their own.
 * - At most 4 lines each. Only what students would notice, so no small fixes. When full, drop the least important.
 * - At most 5 entries. Remove the oldest to add a new one.
 * - The date is of the latest change in the entry.
 */
export const RELEASES: { version: string; date: string; changes: string[] }[] = [
  {
    version: '2.2',
    date: '30 Dec 2026',
    changes: [
      'Sync a plan and your settings between devices',
      'Add your timetable to your calendar, or save it as a PNG or PDF',
      'NUS College students can plan their degree',
      'See your theme and menu as you pick them in setup',
    ],
  },
  { version: '2.1', date: '29 Dec 2026', changes: ['Weekly timetable with dates', 'Simpler Home page', 'Backups include your settings', 'Faster loading'] },
  { version: '2.0', date: '29 Dec 2026', changes: ['One search for courses and venues', 'Prerequisite trees', 'New dock and backgrounds'] },
];

export function WhatsNew() {
  return (
    <Card aria-labelledby="whats-new" className="flex flex-col gap-1">
      <CardTitle id="whats-new">What’s new</CardTitle>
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
