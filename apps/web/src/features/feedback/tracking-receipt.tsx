import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';

export function TrackingReceipt({ url }: { url: string }) {
  const [message, setMessage] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage('Private link copied.');
    } catch {
      setMessage('Copy the link from the box, or open it and bookmark the page.');
    }
  }
  return (
    <div className="mt-3 flex w-full flex-col gap-3 text-left text-[13px]">
      <p className="m-0">Save this private link to check the status and resolution note. No email or account is needed. Anyone with the link can view those updates.</p>
      <Input aria-label="Private feedback tracking link" readOnly value={url} onFocus={(e) => e.target.select()} />
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void copy()}>Copy private link</Button>
        <Button asChild>
          <a href={url} target="_blank" rel="noreferrer">
            View status
          </a>
        </Button>
      </div>
      {message && (
        <p role="status" className="m-0">
          {message}
        </p>
      )}
    </div>
  );
}
