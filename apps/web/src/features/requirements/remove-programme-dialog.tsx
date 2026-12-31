import { ADDITIONAL_LABEL, additionalName, removeProgramme, type AdditionalKind, type CurriculumData } from '@plannerpromax/curriculum';
import type { Plan } from '@plannerpromax/domain';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/components/toaster';
import { plans } from '@/lib/plans';

export function RemoveProgrammeDialog({ data, plan, kind, id, onClose }: { data: CurriculumData; plan: Plan; kind: AdditionalKind; id: string; onClose: () => void }) {
  const name = additionalName(data, kind, id);
  const label = ADDITIONAL_LABEL[kind].toLowerCase();
  const units = plan.slots.filter((s) => s.programme === `${ADDITIONAL_LABEL[kind]}: ${name}`).reduce((sum, s) => sum + s.units, 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function remove() {
    setBusy(true);
    try {
      // update the latest saved plan so concurrent edits are preserved and Undo restores the programme
      await plans.update(plan.id, `Removed ${label} in ${name}`, (draft) => removeProgramme(data, draft, kind, id));
      onClose();
      toast(`Removed ${label} in ${name}. Courses and grades kept.`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent aria-describedby="remove-programme-description">
        <DialogTitle>
          Remove {label} in {name}?
        </DialogTitle>
        <DialogDescription id="remove-programme-description" className="whitespace-pre-line">
          {`This updates ${plan.name}.\nAll courses, grades and semester placements are kept.\n${units ? `${units} units of unfilled spaces go back to your degree.\n` : ''}Other programme requirements still apply.`}
        </DialogDescription>
        {error && <p role="alert">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void remove()} disabled={busy}>
            {busy ? 'Removing…' : `Remove ${label}`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
