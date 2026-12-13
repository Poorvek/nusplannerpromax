import { cn } from '@/lib/utils';

/** On/off toggle. The label and hint are read out with it. */
export function Switch({ label, hint, checked, onChange, className }: { label: string; hint?: string; checked: boolean; onChange: (on: boolean) => void; className?: string }) {
  return (
    <label className={cn('relative flex min-h-11 cursor-pointer items-center justify-between gap-4', className)}>
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-medium">{label}</span>
        {hint && <span className="text-[13px] text-muted">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden
        className={cn(
          'relative h-6 w-10 shrink-0 rounded-full border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent',
          checked ? 'border-accent bg-accent' : 'border-line bg-line',
        )}
      >
        <span className={cn('absolute left-0.5 top-0.5 size-4.5 rounded-full bg-white shadow transition-transform motion-reduce:transition-none', checked && 'translate-x-4')} />
      </span>
    </label>
  );
}
