import type { Plan } from '@plannerpromax/domain';
import { Link } from '@tanstack/react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { DownloadCloud, ShieldCheck, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { lastTermMilestone } from '@/lib/academic-calendar';
import { exportPlanFile } from '@/lib/backup';
import { db, type MetaEntry } from '@/lib/db';
import { useSyncState } from '@/lib/sync-state';
import { promptInstall, useInstallKind } from './install';

const DAY = 86_400_000;
const BACKUP_AFTER_DAYS = 30;
const RESHOW_AFTER_DAYS = 14;

const older = (iso: string | undefined, days: number, now: number) => !iso || now - Date.parse(iso) > days * DAY;

/** One calm card for the two ways a plan can be lost: not installed (Safari clears idle sites) and no recent backup. */
export function SafetyCard({ plan }: { plan: Plan }) {
  const kind = useInstallKind();
  const meta = useLiveQuery(async () => {
    const rows = await db.meta.bulkGet(['lastExportAt', 'installPromptDismissedAt', 'backupReminderDismissedAt']);
    return { lastExportAt: rows[0]?.value, install: rows[1]?.value, backup: rows[2]?.value };
  }, []);
  const sync = useSyncState(plan.id);
  // A synced plan is kept off this device too.
  if (!meta || sync === undefined || (sync?.on && !sync.gone)) return null;
  const now = Date.now();
  const showInstall = kind !== null && older(meta.install, RESHOW_AFTER_DAYS, now);
  // Once a semester: a new term starting or exams ending since the last backup asks again, as does a month without one.
  const milestone = lastTermMilestone(new Date(now + 8 * 3_600_000).toISOString().slice(0, 10));
  const before = (iso: string | undefined) => !iso || (milestone !== null && iso.slice(0, 10) < milestone);
  const newTerm = Boolean(meta.lastExportAt) && before(meta.lastExportAt);
  const showBackup =
    plan.modules.length > 0 && (older(meta.lastExportAt, BACKUP_AFTER_DAYS, now) || newTerm) && (older(meta.backup, RESHOW_AFTER_DAYS, now) || before(meta.backup));
  if (!showInstall && !showBackup) return null;

  const dismiss = () => {
    const at = new Date().toISOString();
    const keys: MetaEntry['key'][] = [];
    if (showInstall) keys.push('installPromptDismissedAt');
    if (showBackup) keys.push('backupReminderDismissedAt');
    void db.meta.bulkPut(keys.map((key) => ({ key, value: at })));
  };

  return (
    <Card aria-label="Keep your plan safe" className="relative flex flex-col gap-3 p-4 pr-12">
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="absolute right-1 top-1 grid size-11 place-items-center rounded-lg text-muted hover:bg-canvas md:size-9"
      >
        <X className="size-4" aria-hidden />
      </button>
      <div className="flex items-start gap-2.5">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
        <div className="flex flex-col gap-1 text-[13px]">
          <b className="text-sm">Keep your plan safe</b>
          <span>Your plan is only stored in this browser.</span>
          {showInstall && <span>Install the app so it is kept.</span>}
          {showBackup && <span>{!meta.lastExportAt ? 'You have no backup yet.' : newTerm ? 'New term since your last backup.' : 'Last backup was over a month ago.'}</span>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {showInstall && kind === 'prompt' && (
          <Button variant="primary" onClick={() => void promptInstall()}>
            <DownloadCloud aria-hidden /> Install app
          </Button>
        )}
        {showInstall && kind !== 'prompt' && (
          <Button asChild variant="primary">
            <Link to="/settings" hash="data">
              <DownloadCloud aria-hidden /> How to install
            </Link>
          </Button>
        )}
        {showBackup && (
          <Button variant={showInstall ? 'outline' : 'primary'} onClick={() => void exportPlanFile(plan)}>
            Back up your plan
          </Button>
        )}
        <Button variant="ghost" onClick={dismiss}>
          Not now
        </Button>
      </div>
    </Card>
  );
}
