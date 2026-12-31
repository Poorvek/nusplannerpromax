import { Check, PanelTop, PanelBottom, PanelLeft, PanelRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { ChoiceField } from '@/components/ui/pickers';
import { useMedia } from '@/lib/hooks';
import { backgrounds, desktopNav, dockLock, dockMode, edges, position, wallpaper } from '@/lib/appearance';
import { setTheme, THEME_OPTIONS, useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';
import { LookPreview } from './look-preview';

const icons = { top: PanelTop, left: PanelLeft, right: PanelRight, bottom: PanelBottom };
const option =
  'min-h-11 items-center gap-2 rounded-xl border border-line-strong bg-surface px-3 text-sm aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent disabled:opacity-60';

/** A small picture of the result with its name under it. */
function PreviewButton({ name, on, onPick, className, children }: { name: string; on: boolean; onPick: () => void; className?: string; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onPick} className="group flex flex-col gap-1.5 text-left text-[13px] font-medium aria-pressed:text-accent">
      <span
        className={cn(
          'relative flex w-full overflow-hidden rounded-xl border border-line-strong group-hover:border-accent group-aria-pressed:ring-2 group-aria-pressed:ring-accent',
          className,
        )}
      >
        {children}
        {on && <Check aria-hidden className="absolute right-1.5 top-1.5 size-5 rounded-full bg-accent p-1 text-inverse" />}
      </span>
      {name}
    </button>
  );
}

const line = (className: string) => <span className={cn('h-1 rounded-full', className)} />;

export function BackgroundPicker({ hint }: { hint?: string }) {
  const background = wallpaper.useValue();
  return (
    <ChoiceField label="Background" hint={hint}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {backgrounds.map((name) => (
          <PreviewButton key={name} name={name} on={background === name} onPick={() => wallpaper.set(name)} className="h-20">
            <span aria-hidden data-wallpaper={name} className="wallpaper flex size-full items-center justify-center">
              <span className="flex w-3/5 flex-col gap-1.5 rounded-lg border border-white/50 bg-surface/55 p-2.5 shadow-sm">
                {line('w-1/2 bg-ink/45')}
                {line('w-full bg-ink/15')}
              </span>
            </span>
          </PreviewButton>
        ))}
      </div>
    </ChoiceField>
  );
}

/** Light, dark or the device's own, each drawn in its own colours whatever is on now. */
function ThemePicker() {
  const theme = useTheme();
  const page = (dark: boolean) => (
    <span className={cn('flex h-full flex-1 flex-col justify-center gap-1.5 px-3', dark ? 'bg-[#0f0f11]' : 'bg-[#fbfbf9]')}>
      {line(cn('w-1/2', dark ? 'bg-white/70' : 'bg-black/60'))}
      {line(cn('w-full', dark ? 'bg-white/25' : 'bg-black/15'))}
      {line('w-1/3 bg-accent')}
    </span>
  );
  return (
    <ChoiceField label="Theme">
      <div className="grid grid-cols-3 gap-3">
        {THEME_OPTIONS.map(({ value, label }) => (
          <PreviewButton key={value} name={value === 'system' ? 'Match device' : label} on={theme === value} onPick={() => setTheme(value)} className="h-20">
            <span aria-hidden className="flex size-full">
              {value !== 'dark' && page(false)}
              {value !== 'light' && page(true)}
            </span>
          </PreviewButton>
        ))}
      </div>
    </ChoiceField>
  );
}

/** Sidebar or dock. Computers only: phones always have the dock along the bottom. */
export function MenuPicker() {
  const nav = desktopNav.useValue();
  const background = wallpaper.useValue();
  const page = (
    <span className="flex flex-1 flex-col gap-2 p-3">
      <span className="h-6 rounded-md bg-surface/80" />
      <span className="flex-1 rounded-md bg-surface/80" />
    </span>
  );
  return (
    <ChoiceField label="Menu">
      <div className="grid grid-cols-2 gap-3">
        <PreviewButton name="Sidebar" on={nav === 'sidebar'} onPick={() => desktopNav.set('sidebar')} className="h-32">
          <span aria-hidden data-wallpaper={background} className="wallpaper flex size-full">
            <span className="flex w-1/4 flex-col gap-2 border-r border-line bg-surface/60 p-2.5">
              {line('w-full bg-accent')}
              {line('w-4/5 bg-ink/30')}
              {line('w-full bg-ink/30')}
              {line('w-3/5 bg-ink/30')}
            </span>
            {page}
          </span>
        </PreviewButton>
        <PreviewButton name="Dock" on={nav === 'dock'} onPick={() => desktopNav.set('dock')} className="h-32">
          <span aria-hidden data-wallpaper={background} className="wallpaper flex size-full">
            {page}
            <span className="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-2 rounded-full border border-line bg-surface px-3 py-1.5 shadow-md">
              {[0, 1, 2, 3, 4].map((i) => (
                <span key={i} className={cn('size-2 rounded-full', i ? 'bg-ink/30' : 'bg-accent')} />
              ))}
            </span>
          </span>
        </PreviewButton>
      </div>
      <div className="grid grid-cols-2 gap-3 whitespace-pre-line text-xs text-muted">
        <span>{'Always open on the left.\nAlso shows your semester and next date.'}</span>
        <span>{'A small floating bar.\nLeaves more room for your plan.'}</span>
      </div>
    </ChoiceField>
  );
}

/** How the dock behaves. Shown only while the dock is in use. */
function DockOptions() {
  const dock = position.useValue();
  const mode = dockMode.useValue();
  const locked = dockLock.useValue() === 'locked';
  return (
    <>
      <ChoiceField
        label="Dock visibility"
        hint={
          mode === 'auto'
            ? 'Hides after 3 seconds.\nMove to its edge to bring it back.'
            : mode === 'hidden'
              ? 'Use the menu button in the top bar instead.'
              : 'Stays on top of the page.'
        }
      >
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['auto', 'Auto-hide'],
              ['always', 'Always visible'],
              ['hidden', 'Hidden'],
            ] as const
          ).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={mode === value} onClick={() => dockMode.set(value)} className={option}>
              {label}
            </button>
          ))}
        </div>
      </ChoiceField>
      <ChoiceField label="Dock position" hint={locked ? 'Unlock to move it.' : 'You can also drag the dock by its grip.'}>
        <div className="flex flex-wrap gap-2">
          {edges.map((edge) => {
            const Icon = icons[edge];
            return (
              <button type="button" key={edge} disabled={locked} aria-pressed={dock === edge} onClick={() => position.set(edge)} className={cn(option, 'flex capitalize')}>
                <Icon aria-hidden className="size-4" />
                {edge}
              </button>
            );
          })}
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={locked} onChange={(e) => dockLock.set(e.target.checked ? 'locked' : 'free')} className="size-4 accent-accent" />
          Lock dock position
        </label>
      </ChoiceField>
    </>
  );
}

export function MenuSettings() {
  const nav = desktopNav.useValue();
  return (
    <>
      <MenuPicker />
      {nav === 'dock' && <DockOptions />}
    </>
  );
}

/** The last step of first-time setup. The preview stays in view and changes with every choice. */
export function PickLook() {
  const wide = useMedia('(min-width: 768px)');
  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:items-start">
      <LookPreview className="sticky top-3 z-20 lg:top-6 lg:order-last" />
      <div className="flex min-w-0 flex-col gap-6">
        <ThemePicker />
        {wide && <MenuPicker />}
        <BackgroundPicker />
      </div>
    </div>
  );
}
