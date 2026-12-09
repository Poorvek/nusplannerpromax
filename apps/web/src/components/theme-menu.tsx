import { Monitor, Moon, Sun } from 'lucide-react';
import { setTheme, THEME_OPTIONS, useTheme, type ThemeChoice } from '@/lib/theme';
import { cn } from '@/lib/utils';

const ICONS: Record<ThemeChoice, typeof Sun> = { light: Sun, dark: Moon, system: Monitor };

/**
 * Three-way pill for Light / Dark / System. A thumb slides under the chosen icon.
 * Used at the top right on desktop, in the phone top bar, and in Settings (with labels).
 */
export function ThemeMenu({ className, labels = false }: { className?: string; labels?: boolean }) {
  const theme = useTheme();
  const index = THEME_OPTIONS.findIndex((o) => o.value === theme);
  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className={cn('relative grid shrink-0 grid-cols-3 rounded-full border border-line bg-canvas p-0.5', labels ? 'w-full max-w-xs' : 'w-[78px] sm:w-[90px]', className)}
    >
      <span
        aria-hidden
        className="absolute inset-y-0.5 left-0.5 w-[calc((100%-4px)/3)] rounded-full bg-surface shadow-sm ring-1 ring-line transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none"
        style={{ transform: `translateX(${index * 100}%)` }}
      />
      {THEME_OPTIONS.map((o) => {
        const Icon = ICONS[o.value];
        const on = o.value === theme;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={o.label}
            title={o.label}
            onClick={() => setTheme(o.value)}
            className={cn(
              'relative z-10 flex h-6 items-center sm:h-7 justify-center gap-1.5 rounded-full text-[13px] transition-colors duration-300 motion-reduce:transition-none',
              labels && 'h-8',
              on ? 'text-ink' : 'text-muted hover:text-ink',
            )}
          >
            <Icon className={cn('size-3.5 transition-transform duration-300 motion-reduce:transition-none', on && 'scale-110')} aria-hidden />
            {labels && <span>{o.label}</span>}
          </button>
        );
      })}
    </div>
  );
}
