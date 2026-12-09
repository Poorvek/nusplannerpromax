import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

const control = 'w-full rounded-[9px] border border-line-strong bg-surface min-h-10 px-3 py-2 text-base text-ink sm:min-h-9 sm:text-sm placeholder:text-muted';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(control, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<'select'>) {
  return <select className={cn(control, className)} {...props} />;
}

/** A label wrapping its control, with an optional hint underneath. */
export function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn('flex flex-col gap-1.5 text-[13px] font-medium', className)}>
      {label}
      {children}
      {hint && <span className="whitespace-pre-line text-xs font-normal text-muted">{hint}</span>}
    </label>
  );
}
