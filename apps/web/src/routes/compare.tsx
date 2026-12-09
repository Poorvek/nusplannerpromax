import { createFileRoute } from '@tanstack/react-router';
import { CompareView } from '@/features/compare/compare-view';

export const Route = createFileRoute('/compare')({ component: CompareView });
