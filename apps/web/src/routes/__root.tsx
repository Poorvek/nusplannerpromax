import { createRootRoute, Link, Outlet, useRouterState } from '@tanstack/react-router';
import { useEffect } from 'react';
import { AppShell } from '@/components/app-shell';
import { recordVisit } from '@/lib/visits';

function Root() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    if (path === '/share') recordVisit({ page: path });
  }, [path]);
  // A shared plan must open for visitors who have no plan of their own, so it skips the setup gate.
  // The feedback inbox is ours, not the student's, so it has no plan around it either.
  return path === '/share' || path === '/inbox' || path === '/feedback' ? <Outlet /> : <AppShell />;
}

function NotFound() {
  return (
    <section className="flex flex-col items-start gap-3">
      <h1 className="m-0 text-[26px] font-semibold leading-tight tracking-tight md:text-[30px]">Page not found</h1>
      <p className="m-0 text-muted">The link may be old or mistyped.</p>
      <Link to="/" className="font-semibold text-accent">
        Go to Home
      </Link>
    </section>
  );
}

export const Route = createRootRoute({ component: Root, notFoundComponent: NotFound });
