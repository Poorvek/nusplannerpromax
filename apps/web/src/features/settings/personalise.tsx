import { Check, PanelTop, PanelBottom, PanelLeft, PanelRight } from 'lucide-react';
import { ChoiceField } from '@/components/ui/pickers';
import { useMedia } from '@/lib/hooks';
import { backgrounds, desktopNav, dockLock, dockMode, edges, position, wallpaper } from '@/lib/appearance';

const icons = { top: PanelTop, left: PanelLeft, right: PanelRight, bottom: PanelBottom };

export function Personalise() {
  const wide = useMedia('(min-width: 768px)');
  const background = wallpaper.useValue();
  const dock = position.useValue();
  const mode = dockMode.useValue();
  const locked = dockLock.useValue() === 'locked';
  const nav = desktopNav.useValue();
  return <>
    <ChoiceField label="Background" hint="Changes apply to every plan on this device.">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {backgrounds.map((name) => (
          <button type="button" key={name} aria-pressed={background === name} onClick={() => wallpaper.set(name)}
            className="group flex flex-col gap-1.5 text-left text-[13px] font-medium aria-pressed:text-accent">
            <span data-wallpaper={name} className="wallpaper relative flex h-20 w-full items-center justify-center rounded-xl border border-line-strong group-hover:border-accent group-aria-pressed:ring-2 group-aria-pressed:ring-accent group-aria-pressed:ring-offset-2">
              <span aria-hidden className="flex w-3/5 flex-col gap-1.5 rounded-lg border border-white/50 bg-surface/55 p-2.5 shadow-sm backdrop-blur-sm">
                <span className="h-1 w-1/2 rounded-full bg-ink/45" />
                <span className="h-1 w-full rounded-full bg-ink/15" />
              </span>
              {background === name && <Check aria-hidden className="absolute right-1.5 top-1.5 size-5 rounded-full bg-accent p-1 text-inverse" />}
            </span>
            {name}
          </button>
        ))}
      </div>
    </ChoiceField>
    <ChoiceField label="Dock visibility" hint={mode === 'auto' ? 'Hides after 3 seconds. Move to the dock edge or tap the small handle to reveal it.' : mode === 'hidden' ? 'Use the menu in the top bar to open pages.' : 'The dock stays on top of the page.'}>
      <div className="flex flex-wrap gap-2">
        {([['auto', 'Auto-hide'], ['always', 'Always visible'], ['hidden', 'Hidden']] as const).map(([value, label]) => (
          <button key={value} type="button" aria-pressed={mode === value && (!wide || nav === 'dock')}
            onClick={() => { dockMode.set(value); if (wide) desktopNav.set('dock'); }}
            className="min-h-11 rounded-xl border border-line-strong bg-surface px-3 text-sm aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent">
            {label}
          </button>
        ))}
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" checked={locked} onChange={(e) => dockLock.set(e.target.checked ? 'locked' : 'free')} className="size-4 accent-accent" />
        Lock dock position
      </label>
    </ChoiceField>
    <ChoiceField label="Dock position" hint={locked ? "Unlock to change the dock position." : "Drag the grip to an edge or tap it to cycle through positions."}>
      <div className="flex flex-wrap gap-2">
        {edges.map((edge) => {
          const Icon = icons[edge];
          return <button type="button" key={edge} disabled={locked} aria-pressed={dock === edge && (!wide || nav === 'dock')}
            onClick={() => { position.set(edge); if (wide) desktopNav.set('dock'); }}
            className="flex min-h-11 items-center gap-2 disabled:opacity-60 rounded-xl border border-line-strong bg-surface px-3 text-sm capitalize aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent">
            <Icon aria-hidden className="size-4" />{edge}
          </button>;
        })}
        <button type="button" aria-pressed={nav === 'sidebar'} onClick={() => desktopNav.set('sidebar')}
          className="hidden min-h-11 items-center rounded-xl border border-line-strong bg-surface px-3 text-sm aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent md:flex">
          Classic sidebar
        </button>
      </div>
    </ChoiceField>
  </>;
}
