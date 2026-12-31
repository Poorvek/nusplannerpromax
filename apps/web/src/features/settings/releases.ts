import { db } from '@/lib/db';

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
    date: '31 Dec 2026',
    changes: [
      'Sync a plan and your settings between devices',
      'Add your timetable to your calendar, or save it as a PNG or PDF',
      'NUS College students can plan their degree',
      'Add or remove a minor, second major or specialisation any time',
    ],
  },
  { version: '2.1', date: '29 Dec 2026', changes: ['Weekly timetable with dates', 'Simpler Home page', 'Backups include your settings', 'Faster loading'] },
  { version: '2.0', date: '29 Dec 2026', changes: ['One search for courses and venues', 'Prerequisite trees', 'New dock and backgrounds'] },
];

// include the notes so additions to a feature version can be announced too
export const LATEST_RELEASE = RELEASES[0]!;
export const RELEASE_NOTICE_ID = JSON.stringify(LATEST_RELEASE);

export const markReleaseSeen = () => db.meta.put({ key: 'releaseNoticeSeen', value: RELEASE_NOTICE_ID });
