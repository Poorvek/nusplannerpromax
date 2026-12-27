import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { saveResolution, type Report } from './inbox';

export function ResolutionEditor({ report, onSaved }: { report: Report; onSaved: (note: string, revision: string) => void }) {
  const [note, setNote] = useState(report.context.resolution_note ?? '');
  const [revision, setRevision] = useState(report.context.resolution_revision ?? null);
  const [saved, setSaved] = useState(note);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function save() {
    setBusy(true);
    setMessage('');
    try {
      const result = await saveResolution(report.id, note, revision);
      setRevision(result.revision);
      setNote(result.note);
      setSaved(result.note);
      onSaved(result.note, result.revision);
      setMessage(report.has_tracking ? 'Resolution note saved. It is visible through the private tracking link.' : 'Resolution note saved for your records.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save the note.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-line p-3" aria-label="Resolution note">
      <label className="flex flex-col gap-2 text-[13px] font-semibold">
        Resolution note
        <textarea
          value={note}
          maxLength={2000}
          rows={4}
          disabled={busy}
          onChange={(e) => setNote(e.target.value)}
          className="rounded-lg border border-line bg-surface p-3 text-base font-normal sm:text-sm"
        />
      </label>
      <p className="m-0 text-xs text-muted">
        {report.has_tracking
          ? 'Visible to anyone with this report’s private tracking link. Keep personal details out.'
          : 'This older report has no tracking link. The note is saved for your records.'}{' '}
        Saving a note does not change the status.
      </p>
      <Button className="self-start" disabled={busy || note === saved} onClick={() => void save()}>
        {busy ? 'Saving…' : 'Save resolution note'}
      </Button>
      {message && (
        <p role="status" className="m-0 text-[13px]">
          {message}
        </p>
      )}
    </section>
  );
}
