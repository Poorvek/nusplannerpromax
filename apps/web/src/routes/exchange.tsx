import { createFileRoute } from '@tanstack/react-router';
import { ExchangeView } from '@/features/exchange/exchange-view';

export interface ExchangeSearch {
  /** Which tab is open; Exchange when missing. */
  tab?: 'internships';
  /** Exchange semester to show, e.g. Y3S1. */
  sem?: string;
}

export const Route = createFileRoute('/exchange')({
  validateSearch: (s: Record<string, unknown>): ExchangeSearch => ({
    tab: s.tab === 'internships' ? 'internships' : undefined,
    sem: typeof s.sem === 'string' && /^Y\d{1,2}(S1|S2|ST)$/.test(s.sem) ? s.sem : undefined,
  }),
  component: ExchangeView,
});
