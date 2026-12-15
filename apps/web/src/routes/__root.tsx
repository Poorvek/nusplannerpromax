import { createRootRoute, Outlet, useRouterState } from '@tanstack/react-router';
import { AppShell } from '@/components/app-shell';

function Root() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  // A shared plan must open for visitors who have no plan of their own, so it skips the setup gate.
  // The feedback inbox is ours, not the student's, so it has no plan around it either.
  return path === '/share' || path === '/inbox' ? <Outlet /> : <AppShell />;
}

export const Route = createRootRoute({ component: Root });
