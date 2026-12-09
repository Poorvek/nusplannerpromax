import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Merge Tailwind classes, letting later ones win (shadcn/ui convention). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const formatGpa = (gpa: number | null) => (gpa === null ? '–' : gpa.toFixed(2));

export const newId = () => crypto.randomUUID();
