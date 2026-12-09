import { createFileRoute } from '@tanstack/react-router';
import { SharedPlanView } from '@/features/share/shared-plan-view';

export const Route = createFileRoute('/share')({ component: SharedPlanView });
