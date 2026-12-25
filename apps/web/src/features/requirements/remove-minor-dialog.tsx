import { additionalName, removeMinor, type CurriculumData } from '@plannerpromax/curriculum';
import type { Plan } from '@plannerpromax/domain';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/components/toaster';
import { plans } from '@/lib/plans';

export function RemoveMinorDialog({ data, plan, id, onClose }: { data: CurriculumData; plan: Plan; id: string; onClose: () => void }) {
  const name = additionalName(data, 'minor', id);
  const units = plan.slots.filter((s) => s.programme === `Minor: ${name}`).reduce((sum, s) => sum + s.units, 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function remove() {
    setBusy(true);
    try {
      // update the latest saved plan so concurrent edits are preserved and Undo restores the minor
      await plans.update(plan.id, `Removed minor in ${name}`, (draft) => removeMinor(data, draft, id));
      onClose();
      toast(`Removed minor in ${name}. Courses and grades kept.`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent aria-describedby="remove-minor-description">
        <DialogTitle>Remove minor in {name}?</DialogTitle>
        <DialogDescription id="remove-minor-description" className="whitespace-pre-line">
          {`This updates ${plan.name}.\nAll courses, grades and semester placements are kept.\n${units ? `${units} units of unfilled minor spaces become unrestricted electives.\n` : ''}Other programme requirements still apply.`}
        </DialogDescription>
        {error && <p role="alert">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void remove()} disabled={busy}>
            {busy ? 'Removing…' : 'Remove minor'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
