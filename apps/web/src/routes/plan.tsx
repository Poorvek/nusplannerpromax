import { createFileRoute } from '@tanstack/react-router';
import { PlanBoard } from '@/features/plan/plan-board';

export interface PlanSearch {
  /** Module id whose sheet opens on arrival. */
  open?: string;
  /** Semester id to scroll to. */
  sem?: string;
  /** Scroll to the "Not placed yet" tray. */
  tray?: 1;
  /** Module id to scroll to and highlight. */
  show?: string;
}

export const Route = createFileRoute('/plan')({
  validateSearch: (s: Record<string, unknown>): PlanSearch => ({
    open: typeof s.open === 'string' && s.open ? s.open : undefined,
    sem: typeof s.sem === 'string' && s.sem ? s.sem : undefined,
    tray: s.tray === 1 || s.tray === true || s.tray === '1' ? 1 : undefined,
    show: typeof s.show === 'string' && s.show ? s.show : undefined,
  }),
  component: PlanBoard,
});
