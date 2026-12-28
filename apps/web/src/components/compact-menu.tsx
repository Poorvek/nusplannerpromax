import * as Popover from '@radix-ui/react-popover';
import { Link } from '@tanstack/react-router';
import { Menu } from 'lucide-react';
import { destinations } from './navigation';

/** Keep destinations reachable even with the floating dock switched off. */
export function CompactMenu() {
  return <Popover.Root>
    <Popover.Trigger aria-label="Open navigation" className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-surface">
      <Menu className="size-5" aria-hidden />
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content aria-label="Pages" collisionPadding={12} sideOffset={6} className="z-[65] rounded-2xl border border-line bg-surface p-2 shadow-xl">
        <nav aria-label="Main">
          {destinations.map(({ to, label, icon: Icon }) => (
            <Popover.Close asChild key={to}>
              <Link to={to} activeOptions={{ exact: to === '/' }} className="flex min-h-11 items-center gap-3 rounded-xl px-3 hover:bg-canvas [&.active]:text-accent">
                <Icon className="size-4" aria-hidden />{label}
              </Link>
            </Popover.Close>
          ))}
        </nav>
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>;
}
