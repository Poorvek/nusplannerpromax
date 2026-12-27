import type { Plan } from '@plannerpromax/domain';
import { useLiveQuery } from 'dexie-react-hooks';
import { Download, DownloadCloud } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { exportPlanFile } from '@/lib/backup';
import { db } from '@/lib/db';
import { INSTALL_STEP, isStandalone, promptInstall, useInstallKind } from './install';

/** How to install the app here. Safari keeps an installed app's data apart from the browser's, so there the plan has to be moved across. */
export function InstallCard({ plan, onMessage }: { plan: Plan; onMessage: (message: string) => void }) {
  const kind = useInstallKind();
  const several = (useLiveQuery(() => db.plans.count(), []) ?? 0) > 1;
  if (isStandalone()) return null;
  return (
    <Card aria-labelledby="install-settings" className="flex flex-col gap-3">
      <CardTitle id="install-settings">Install app</CardTitle>
      <div className="text-[13px] text-muted">
        <p className="m-0">Opens from its own icon, full screen.</p>
        <p className="m-0">Works offline.</p>
      </div>
      {kind === 'prompt' && (
        <Button variant="primary" className="self-start" onClick={() => void promptInstall()}>
          <DownloadCloud aria-hidden /> Install app
        </Button>
      )}
      {(kind === 'ios' || kind === 'mac-safari') && (
        <>
          <p className="m-0 text-sm font-medium">The app starts empty, so move your plan across.</p>
          <ol className="m-0 flex list-decimal flex-col gap-3 pl-5 text-sm">
            <li>
              Back up your plan.
              <Button variant="primary" className="mt-2 flex" onClick={() => void exportPlanFile(plan).then(() => onMessage('Backup downloaded.'))}>
                <Download aria-hidden /> Back up “{plan.name}”
              </Button>
              {several && <span className="mt-2 block text-[13px] text-muted">Switch plans to back up each one.</span>}
            </li>
            <li>{INSTALL_STEP[kind]}</li>
            <li>Open the app, tap Import a backup and choose the file.</li>
          </ol>
        </>
      )}
      {kind === null && (
        <div className="text-[13px] text-muted">
          <p className="m-0">Already installed? Open it from your home screen or apps.</p>
          <p className="m-0">On Android, open this site in Chrome to install.</p>
          <p className="m-0">On iPhone, use Safari.</p>
          <p className="m-0">On a computer, use Chrome, Edge or Safari.</p>
        </div>
      )}
    </Card>
  );
}
