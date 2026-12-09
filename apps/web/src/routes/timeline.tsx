import { createFileRoute, redirect } from '@tanstack/react-router';

/** Old bookmarks and installed shortcuts to the Timeline land on Explore, which replaced it. */
export const Route = createFileRoute('/timeline')({
  beforeLoad: () => {
    throw redirect({ to: '/explore', replace: true });
  },
});
