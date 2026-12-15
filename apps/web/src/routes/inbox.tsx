import { createFileRoute } from '@tanstack/react-router';
import { InboxView } from '@/features/inbox/inbox-view';

export const Route = createFileRoute('/inbox')({
  // The open report, so the back button works on phones and a report can be linked to.
  validateSearch: (s: Record<string, unknown>): { id?: string } => (typeof s.id === 'string' ? { id: s.id } : {}),
  component: InboxView,
});
