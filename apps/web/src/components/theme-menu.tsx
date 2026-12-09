import * as PopoverPrimitive from '@radix-ui/react-popover';
import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { setTheme, THEME_OPTIONS, useTheme, type ThemeChoice } from '@/lib/theme';
import { cn } from '@/lib/utils';

const ICONS: Record<ThemeChoice, typeof Sun> = { light: Sun, dark: Moon, system: Monitor };

/** Icon button that opens Light / Dark / System. Used at the top right on desktop and in the phone top bar. */
export function ThemeMenu({ className }: { className?: string }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const Icon = ICONS[theme];
  const current = THEME_OPTIONS.find((o) => o.value === theme)!;
  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger
        aria-label={`Theme: ${current.label}`}
        title={`Theme: ${current.label}`}
        className={cn('flex items-center justify-center rounded-[9px] text-ink hover:bg-line/60', className)}
      >
        <Icon className="size-5 md:size-4" aria-hidden />
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content align="end" sideOffset={6} collisionPadding={12} className="z-[60] w-40 rounded-xl border border-line bg-surface p-1 shadow-lg">
          <div role="radiogroup" aria-label="Theme" className="flex flex-col">
            {THEME_OPTIONS.map((o) => {
              const OptionIcon = ICONS[o.value];
              return (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={o.value === theme}
                  onClick={() => {
                    setTheme(o.value);
                    setOpen(false);
                  }}
                  className="flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-left text-sm hover:bg-canvas md:min-h-9 md:text-[13px]"
                >
                  <OptionIcon className="size-4 text-muted" aria-hidden />
                  <span className="flex-1">{o.label}</span>
                  {o.value === theme && <Check className="size-4 text-accent" aria-hidden />}
                </button>
              );
            })}
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
