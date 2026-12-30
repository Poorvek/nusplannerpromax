import type { Plan } from '@plannerpromax/domain';
import { useLiveQuery } from 'dexie-react-hooks';
import { Download, DownloadCloud } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { exportPlanFile } from '@/lib/backup';
import { db } from '@/lib/db';
import { useSyncState } from '@/lib/sync-state';
import { INSTALL_STEP, installHint, isStandalone, promptInstall, useInstallKind } from './install';

/** How to install the app here. Safari keeps an installed app's data apart from the browser's, so there the plan has to be moved across. */
export function InstallCard({ plan, onMessage }: { plan: Plan; onMessage: (message: string) => void }) {
  const kind = useInstallKind();
  const several = (useLiveQuery(() => db.plans.count(), []) ?? 0) > 1;
  const synced = useSyncState(plan.id)?.on;
  if (isStandalone()) return null;
  return (
    <Card aria-labelledby="install-settings" className="flex flex-col gap-3">
      <CardTitle id="install-settings">Install app</CardTitle>
      <p className="m-0 text-[13px] text-muted">Full screen, and works offline.</p>
      {kind === 'prompt' && (
        <Button variant="primary" className="self-start" onClick={() => void promptInstall()}>
          <DownloadCloud aria-hidden /> Install app
        </Button>
      )}
      {(kind === 'ios' || kind === 'mac-safari') && (
        <ol className="m-0 flex list-decimal flex-col gap-2.5 pl-5 text-sm">
          {!synced && (
            <li>
              <Button size="sm" onClick={() => void exportPlanFile(plan).then(() => onMessage('Backup downloaded.'))}>
                <Download aria-hidden /> Back up “{plan.name}”
              </Button>
              {several && <span className="mt-1 block text-[13px] text-muted">Do this for each plan.</span>}
            </li>
          )}
          <li>{INSTALL_STEP[kind]}</li>
          <li>Open the app and {synced ? 'enter your sync code' : 'import the backup'}.</li>
        </ol>
      )}
      {kind === null && <p className="m-0 text-sm">{installHint()}</p>}
    </Card>
  );
}
