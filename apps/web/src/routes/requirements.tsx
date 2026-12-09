import { createFileRoute } from '@tanstack/react-router';
import { RequirementsView } from '@/features/requirements/requirements-view';

export const Route = createFileRoute('/requirements')({ component: RequirementsView });
