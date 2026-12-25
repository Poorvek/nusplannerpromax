import { createFileRoute } from '@tanstack/react-router';
import { FeedbackTrackingView } from '@/features/feedback/feedback-tracking-view';

export const Route = createFileRoute('/feedback')({ component: FeedbackTrackingView });
