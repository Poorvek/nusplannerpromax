import { createFileRoute } from '@tanstack/react-router';
import { ExploreView } from '@/features/explore/explore-view';

export const Route = createFileRoute('/explore')({ component: ExploreView });
