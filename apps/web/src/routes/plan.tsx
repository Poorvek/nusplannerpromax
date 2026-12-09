import { createFileRoute } from '@tanstack/react-router';
import { PlanBoard } from '@/features/plan/plan-board';

export const Route = createFileRoute('/plan')({ component: PlanBoard });
