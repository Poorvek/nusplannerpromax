import { createFileRoute } from '@tanstack/react-router';
import { ExploreView } from '@/features/explore/explore-view';

export interface ExploreSearch {
  /** Which tab is open; key dates when missing. */
  tab?: 'whatif';
}

export const Route = createFileRoute('/explore')({
  validateSearch: (s: Record<string, unknown>): ExploreSearch => ({ tab: s.tab === 'whatif' ? 'whatif' : undefined }),
  component: ExploreView,
});
