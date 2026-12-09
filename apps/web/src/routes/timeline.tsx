import { createFileRoute } from '@tanstack/react-router';
import { TimelineView } from '@/features/timeline/timeline-view';

export const Route = createFileRoute('/timeline')({ component: TimelineView });
