import { cn } from '@/lib/utils';
import { CODE_LENGTH, readCode, showCode } from './code';

/** Shown faintly in the empty boxes, so the shape of a code is clear before typing. */
const TEMPLATE = 'K7QM2XPD9RTAW4HN';

/** The sync code as a row of boxes, like a one-time code. One real field lies over them, so pasting and phone keyboards just work. */
export function CodeInput({ value, onChange, onEnter }: { value: string; onChange: (code: string) => void; onEnter: () => void }) {
  return (
    <div className="group relative flex flex-wrap justify-between gap-x-3 gap-y-2">
      <input
        aria-label="Sync code, 16 letters and numbers"
        value={showCode(value)}
        onChange={(e) => onChange(readCode(e.target.value))}
        onKeyDown={(e) => e.key === 'Enter' && value.length === CODE_LENGTH && onEnter()}
        // The boxes only show typing at the end, so the caret stays there. It is invisible: iPhones draw it even at zero opacity.
        onSelect={(e) => {
          const { value: text, selectionStart, selectionEnd } = e.currentTarget;
          if (selectionStart === selectionEnd && selectionEnd !== text.length) e.currentTarget.setSelectionRange(text.length, text.length);
        }}
        autoFocus
        autoComplete="off"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        className="absolute inset-0 z-10 size-full cursor-text text-base caret-transparent opacity-0"
      />
      {[0, 4, 8, 12].map((from) => (
        <div key={from} aria-hidden className="grid flex-[1_1_40%] grid-cols-4 gap-1 sm:flex-1">
          {[0, 1, 2, 3].map((n) => {
            const i = from + n;
            return (
              <span
                key={n}
                className={cn(
                  'grid h-12 place-items-center rounded-lg border-[1.5px] font-mono text-lg font-semibold transition-colors',
                  value[i] ? 'border-ink bg-surface text-ink' : 'border-line-strong bg-canvas text-muted/45',
                  i === Math.min(value.length, CODE_LENGTH - 1) && 'group-focus-within:border-accent group-focus-within:ring-3 group-focus-within:ring-accent/25',
                )}
              >
                {value[i] ?? TEMPLATE[i]}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
