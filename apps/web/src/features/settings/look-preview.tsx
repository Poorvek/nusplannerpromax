import { CalendarClock } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Logo } from '@/components/logo';
import { destinations, dockPages } from '@/components/navigation';
import { Card } from '@/components/ui/card';
import { desktopNav, position, wallpaper } from '@/lib/appearance';
import { useMedia } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import '@/components/glass.css';

const bar = (className: string) => <span className={cn('block h-2 rounded-full bg-ink/15', className)} />;

/**
 * A small working copy of the app, wearing the background, theme and menu picked so far.
 * It uses the app's own menu styles. The scaled stage holds their fixed positions, so the dock sits inside it.
 */
export function LookPreview({ className }: { className?: string }) {
  const background = wallpaper.useValue();
  const wide = useMedia('(min-width: 768px)');
  const sidebar = desktopNav.useValue() === 'sidebar' && wide;
  // Phones always have the dock along the bottom.
  const chosen = position.useValue();
  const edge = wide ? chosen : 'bottom';
  const side = edge === 'left' || edge === 'right';
  return (
    <div
      role="img"
      aria-label={`Preview: ${sidebar ? 'sidebar' : 'dock'}, ${background} background`}
      className={cn(
        'h-[190px] w-full animate-pop-in overflow-hidden rounded-2xl border border-line-strong bg-canvas shadow-xl [--s:1] md:h-[300px] md:[--s:.75] lg:h-[340px] lg:[--s:.6]',
        className,
      )}
    >
      <div
        className="planner-shell flex select-none overflow-hidden"
        data-tinted={background !== 'Plain' || undefined}
        style={{ width: 'calc(100% / var(--s))', height: 'calc(100% / var(--s))', transform: 'scale(var(--s))', transformOrigin: '0 0' }}
      >
        <div className="wallpaper planner-wallpaper" data-wallpaper={background} />
        {sidebar && (
          <div className="planner-sidebar flex w-52 shrink-0 animate-page-in flex-col gap-4 border-r border-line bg-sidebar px-4 py-4">
            <span className="flex items-center gap-2.5 px-1">
              <Logo className="size-7 shrink-0" />
              <b className="truncate text-[15px]">PlannerProMax</b>
            </span>
            <span className="flex flex-col gap-0.5">
              {destinations.map(({ to, short, icon: Icon }, i) => (
                <span key={to} className={cn('flex items-center gap-2.5 rounded-[9px] px-3 py-2 text-sm font-medium', i ? 'text-ink/80' : 'bg-ink text-inverse')}>
                  <Icon className="size-4 shrink-0" /> {short}
                </span>
              ))}
            </span>
          </div>
        )}
        <div className={cn('flex min-w-0 flex-1 flex-col gap-4 p-4 md:p-6', !sidebar && edge === 'left' && 'md:pl-24', !sidebar && edge === 'right' && 'md:pr-24')}>
          <b className="text-xl tracking-tight">Good morning</b>
          <Card className="flex items-center gap-3 p-4">
            <CalendarClock className="size-5 shrink-0 text-accent" />
            <span className="flex-1">
              <b className="block text-sm">CS2030S Lecture</b>
              <span className="text-xs text-muted">10:00 · LT19</span>
            </span>
            <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-inverse">Next</span>
          </Card>
          <div className="grid grid-cols-2 gap-4">
            {['Year 1', 'Year 2', 'Year 3', 'Year 4'].map((year) => (
              <Card key={year} className="flex flex-col gap-2.5 p-4">
                <b className="text-sm">{year}</b>
                {bar('w-4/5')}
                {bar('w-full')}
                {bar('w-3/5')}
              </Card>
            ))}
          </div>
        </div>
        {!sidebar && (
          <div
            key={edge}
            className="planner-dock animate-fade-in"
            data-edge={edge}
            data-locked="true"
            // The real dock measures the window; this one measures the preview.
            style={
              {
                position: 'absolute',
                ...(side && { height: 'calc(100% - 48px)' }),
                ...(edge === 'top' && { top: 12 }),
              } as CSSProperties
            }
          >
            <span className="dock-surface" style={{ backdropFilter: 'blur(9px) saturate(165%)' }} />
            {dockPages.map(({ to, short, icon: Icon }, i) => (
              <a key={to} className={i ? undefined : 'active'}>
                <Icon />
                <span>{short}</span>
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
