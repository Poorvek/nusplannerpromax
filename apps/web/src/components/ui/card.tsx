import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Card({ className, ...props }: ComponentProps<'section'>) {
  return <section className={cn('glass-card min-w-0 rounded-[var(--radius-card)] border border-line bg-surface p-5', className)} {...props} />;
}

export function CardTitle({ className, ...props }: ComponentProps<'h2'>) {
  return <h2 className={cn('m-0 text-lg font-semibold tracking-tight', className)} {...props} />;
}
