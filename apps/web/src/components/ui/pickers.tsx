import * as PopoverPrimitive from '@radix-ui/react-popover';
import { BEFORE_NUS, type Semester } from '@plannerpromax/domain';
import { Check, ChevronDown, ChevronRight, Search } from 'lucide-react';
import { Fragment, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { isHover } from '@/lib/hover';
import { cn } from '@/lib/utils';
import { abbreviations } from '@/lib/abbreviations';

/**
 * Tap-friendly replacements for native dropdowns: every option is visible (chips) or one tap away (popover),
 * with radio semantics for screen readers and arrow-key support from the browser's button focus order.
 */

export interface Choice<T extends string | number> {
  value: T;
  label: ReactNode;
  hint?: string;
  disabled?: boolean;
  /** Options sharing a group fold into one chip that unfolds on hover or tap, e.g. the GE pillars. */
  group?: string;
}

/** A requirement category as a chip. GE pillars ("GE · Critique & Expression") fold into one GE chip, NUS College's into another. */
export function categoryChoice(id: string, label: string): Choice<string> {
  const ge = /^(GE|NUSC) · (.+)$/.exec(label);
  return ge ? { value: id, label: ge[2]!, group: ge[1]! } : { value: id, label };
}

/** A labelled group of controls. Use instead of Field when the control is not a single input. */
export function ChoiceField({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <fieldset className={cn('m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0', className)}>
      <legend className="mb-1.5 p-0 text-[13px] font-medium">{label}</legend>
      {children}
      {hint && <span className="whitespace-pre-line text-xs text-muted">{hint}</span>}
    </fieldset>
  );
}

const chip = (on: boolean, size: 'sm' | 'md') =>
  cn(
    'inline-flex items-center justify-center gap-1 rounded-full border font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40',
    size === 'sm' ? 'min-h-9 px-3 text-[13px] md:min-h-8' : 'min-h-10 px-3.5 text-sm',
    // In dark mode a chosen chip is white, like a lit switch; orange stays for main actions.
    on
      ? 'border-accent bg-accent text-inverse dark:border-ink dark:bg-ink dark:text-canvas'
      : 'border-line-strong bg-surface text-ink hover:border-accent hover:text-accent dark:border-transparent dark:bg-line',
  );

/**
 * Arrow keys inside a radiogroup move the selection between its enabled radios (wrapping), like native radios.
 * Pair with `tabStop` so only one radio sits in the tab order.
 */
function radioKeys(e: KeyboardEvent<HTMLElement>) {
  const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
  const step = keys[e.key];
  const radios = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not(:disabled)')];
  const at = radios.indexOf(e.target as HTMLElement);
  if ((step === undefined && e.key !== 'Home' && e.key !== 'End') || at < 0) return;
  e.preventDefault();
  const next = e.key === 'Home' ? radios[0] : e.key === 'End' ? radios.at(-1) : radios[(at + step! + radios.length) % radios.length];
  next?.focus();
  // A popup that closes on pick only moves focus; Enter or Space then picks.
  if (!e.currentTarget.dataset.moveOnly) next?.click();
}

/** Roving tabindex: the chosen radio, or the first enabled one when nothing is chosen, is the single tab stop. */
function tabStops<V>(items: { value: V; disabled?: boolean }[], value: V | null | undefined): V | undefined {
  return (items.find((o) => o.value === value && !o.disabled) ?? items.find((o) => !o.disabled))?.value;
}

/** Arrow keys move a highlight through a list; Enter picks it. Returns the key handler and where the highlight is. */
function useListKeys(count: number, onPick: (i: number) => void) {
  const [active, setActive] = useState(-1);
  const at = active < count ? active : -1;
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (count === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (i + 1) % count);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (i <= 0 ? count - 1 : i - 1));
    } else if (e.key === 'Enter' && at >= 0) {
      e.preventDefault();
      onPick(at);
    } else if (e.key === 'Escape') setActive(-1);
  };
  return { active: at, setActive, onKeyDown };
}

/** Chips where any number can be on, such as the programmes a course also counts for. */
export function ChipToggles({
  label,
  options,
  value,
  onChange,
  more,
}: {
  label: string;
  options: { value: string; label: string; disabled?: boolean }[];
  value: string[];
  onChange: (next: string[]) => void;
  /** A last chip that reveals the rest of the options. */
  more?: { label: string; onClick: () => void };
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            disabled={o.disabled}
            onClick={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])}
            className={chip(on, 'sm')}
          >
            {o.label}
          </button>
        );
      })}
      {more && (
        <button type="button" onClick={more.onClick} className={cn(chip(false, 'sm'), 'border-dashed text-muted')}>
          {more.label}
        </button>
      )}
    </div>
  );
}

/** Single choice shown as chips. Best for up to about a dozen short options. Arrow keys move the choice. */
export function ChipGroup<T extends string | number>({
  options,
  value,
  onChange,
  label,
  size = 'md',
  className,
  more,
}: {
  options: Choice<T>[];
  value: T | null | undefined;
  onChange: (v: T) => void;
  label: string;
  size?: 'sm' | 'md';
  className?: string;
  /** A last chip that reveals the rest of the options. */
  more?: { label: string; onClick: () => void };
}) {
  const [unfolded, setUnfolded] = useState<string | null>(null);
  // Hovering opens a group for as long as the mouse is there. A click, tap or key press holds it open until a choice or another press.
  const held = useRef(false);
  // Chips shown now: loose ones, plus the members of the unfolded group.
  const shown = options.filter((o) => !o.group || o.group === unfolded);
  const stop = tabStops(shown, value);
  const radio = (o: Choice<T>, i = 0) => (
    <button
      key={String(o.value)}
      type="button"
      role="radio"
      aria-checked={o.value === value}
      tabIndex={o.value === stop ? 0 : -1}
      disabled={o.disabled}
      title={o.hint}
      onClick={(e) => {
        onChange(o.value);
        // A tap folds the group back to show the choice; with a mouse, leaving does. Arrow keys also click, and need the options to stay.
        if (held.current && e.detail > 0) {
          held.current = false;
          if ((e.nativeEvent as PointerEvent).pointerType !== 'mouse') setUnfolded(null);
        }
      }}
      className={cn(chip(o.value === value, size), o.group && 'chip-in')}
      style={o.group ? { animationDelay: `${i * 30}ms` } : undefined}
    >
      {o.label}
    </button>
  );
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn('flex flex-wrap gap-1.5', className)}
      onPointerLeave={(e) => isHover(e) && !held.current && setUnfolded(null)}
      onKeyDown={radioKeys}
    >
      {/* Folded groups (GE) go last, so unfolding one adds chips at the end instead of pushing the rest along. */}
      {[...options.filter((o) => !o.group), ...options.filter((o) => o.group)].map((o) => {
        if (!o.group) return radio(o);
        const members = options.filter((x) => x.group === o.group);
        if (members[0] !== o) return null;
        const chosen = members.find((x) => x.value === value);
        const open = unfolded === o.group;
        return (
          <Fragment key={`group-${o.group}`}>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => {
                held.current = !(open && held.current);
                setUnfolded(held.current ? o.group! : null);
              }}
              onPointerEnter={(e) => isHover(e) && setUnfolded(o.group!)}
              className={chip(Boolean(chosen) && !open, size)}
            >
              {chosen && !open ? (
                <>
                  {o.group} · {chosen.label}
                </>
              ) : (
                o.group
              )}
              <ChevronRight className={cn('size-3.5 transition-transform', open && 'rotate-180')} aria-hidden />
            </button>
            {open && members.map((x, i) => radio(x, i))}
          </Fragment>
        );
      })}
      {more && (
        <button type="button" onClick={more.onClick} className={cn(chip(false, size), 'border-dashed text-muted')}>
          {more.label}
        </button>
      )}
    </div>
  );
}

const semShort = (s: Semester) => (s.type === 3 ? 'ST' : `Sem ${s.type}`);

/** Semesters laid out by year: one row per year with Sem 1, Sem 2 and special term. */
export function SemesterPicker({
  semesters,
  value,
  onChange,
  label,
  allow = () => true,
  showSpecial = true,
  fromYear,
  beforeNus,
}: {
  semesters: readonly Semester[];
  value: string | null | undefined;
  onChange: (id: string) => void;
  label: string;
  allow?: (s: Semester) => boolean;
  showSpecial?: boolean;
  /** Hide years before this one behind an "Earlier" chip. */
  fromYear?: number;
  /** Also offer "Before NUS", for exempted courses, behind the same chip. */
  beforeNus?: boolean;
}) {
  const [earlier, setEarlier] = useState(false);
  const all = [...new Set(semesters.map((s) => s.year))];
  const years = earlier || fromYear === undefined ? all : all.filter((y) => y >= fromYear);
  const stop = tabStops(
    semesters.filter((s) => years.includes(s.year) && (showSpecial || s.type !== 3)).map((s) => ({ value: s.id, disabled: !allow(s) })),
    value,
  );
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-col gap-1.5" onKeyDown={radioKeys}>
      {(years.length < all.length || (beforeNus && !earlier && value !== BEFORE_NUS)) && (
        <button type="button" onClick={() => setEarlier(true)} className={cn(chip(false, 'sm'), 'self-start border-dashed text-muted')}>
          Earlier
        </button>
      )}
      {beforeNus && (earlier || value === BEFORE_NUS) && (
        <button
          type="button"
          role="radio"
          aria-checked={value === BEFORE_NUS}
          tabIndex={0}
          onClick={() => onChange(BEFORE_NUS)}
          className={cn(chip(value === BEFORE_NUS, 'sm'), 'self-start')}
        >
          Before NUS (exempted)
        </button>
      )}
      {years.map((y) => {
        const row = semesters.filter((s) => s.year === y && (showSpecial || s.type !== 3));
        if (!row.some(allow)) return null;
        return (
          <div key={y} className="flex items-center gap-2">
            <span className="w-7 shrink-0 text-xs font-semibold text-muted">Y{y}</span>
            <div className="flex flex-wrap gap-1.5">
              {row.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={s.id === value}
                  aria-label={`${s.label} (${s.academicLabel})`}
                  tabIndex={s.id === stop ? 0 : -1}
                  disabled={!allow(s)}
                  onClick={() => onChange(s.id)}
                  className={cn(chip(false, 'sm'), 'rounded-lg', s.id === value && 'border-accent bg-accent-soft text-ink dark:border-ink dark:bg-surface')}
                >
                  {semShort(s)}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** A compact button that opens a panel of choices. For grades and other dense pickers inside rows. */
export function PopoverPicker<T extends string>({
  options,
  value,
  onChange,
  label,
  placeholder = 'Choose',
  columns = 4,
  className,
}: {
  options: Choice<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  placeholder?: string;
  columns?: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger
        aria-label={`${label}: ${current ? String(current.value) || placeholder : placeholder}`}
        className={cn(
          'inline-flex min-h-10 min-w-20 items-center justify-between gap-1.5 rounded-[9px] border border-line-strong bg-surface px-3 text-sm sm:min-h-9 sm:text-[13px]',
          !current?.value && 'text-muted',
          className,
        )}
      >
        {current && current.value ? current.label : placeholder}
        <ChevronDown className="size-3.5 text-muted" aria-hidden />
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="end"
          sideOffset={6}
          collisionPadding={12}
          className="z-[60] rounded-xl border border-line bg-surface p-2 shadow-lg data-[state=open]:animate-pop-in"
          aria-label={label}
        >
          <div
            role="radiogroup"
            aria-label={label}
            className="grid gap-1"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
            data-move-only
            onKeyDown={radioKeys}
          >
            {options.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={o.value === value}
                tabIndex={o.value === tabStops(options, value) ? 0 : -1}
                title={o.hint}
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
                className={cn(
                  'min-h-10 rounded-lg px-2 text-sm font-medium sm:min-h-9',
                  o.value === value ? 'bg-accent text-inverse dark:bg-ink dark:text-canvas' : 'hover:bg-canvas',
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

/** Single choice from a long list, with type-to-filter. Shows the chosen item as a card; tap Change to search again. */
export function SearchPicker<T extends string>({
  options,
  value,
  onChange,
  label,
  placeholder,
  disabled,
  emptyText = 'Nothing matches.',
  autoFocus,
}: {
  options: (Choice<T> & { search?: string })[];
  value: T | '' | null;
  onChange: (v: T) => void;
  label: string;
  placeholder: string;
  disabled?: boolean;
  emptyText?: string;
  /** Put the cursor in the search when it appears, e.g. right after the field before it was answered. */
  autoFocus?: boolean;
}) {
  const id = useId();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(false);
  const chosen = options.find((o) => o.value === value);
  // Abbreviations such as SoC, FASS or BAIS match too; an exact abbreviation is listed first.
  const short = useMemo(() => new Map(options.map((o) => [o.value, abbreviations(typeof o.label === 'string' ? o.label : String(o.value))])), [options]);
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const words = q.split(/\s+/).filter(Boolean);
    const found = options.filter((o) => {
      const text = `${o.search ?? ''} ${typeof o.label === 'string' ? o.label : ''} ${o.hint ?? ''} ${short.get(o.value)!.join(' ')}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
    const exact = (o: (typeof options)[number]) => (short.get(o.value)!.includes(q) ? 0 : 1);
    return q ? [...found].sort((a, b) => exact(a) - exact(b)) : found;
  }, [options, query, short]);

  const shown = results.slice(0, 60);
  const pick = (o: (typeof options)[number]) => {
    onChange(o.value);
    setEditing(false);
    setQuery('');
  };
  const keys = useListKeys(shown.length, (i) => pick(shown[i]!));
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [keys.active]);

  if (chosen && !editing) {
    return (
      <div className="flex min-h-11 items-center justify-between gap-3 rounded-[10px] border border-accent bg-accent-soft/60 px-3 py-2 dark:border-ink/70 dark:bg-line/60">
        <span className="min-w-0">
          <span className="block text-sm font-medium">{chosen.label}</span>
          {chosen.hint && <span className="block whitespace-pre-line text-xs text-muted">{chosen.hint}</span>}
        </span>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="shrink-0 text-[13px] font-medium text-accent hover:underline"
          aria-label={`Change ${label.toLowerCase()}`}
        >
          Change
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          id={id}
          autoFocus={autoFocus}
          role="combobox"
          aria-expanded
          aria-controls={`${id}-list`}
          aria-label={label}
          disabled={disabled}
          value={query}
          autoComplete="off"
          aria-autocomplete="list"
          aria-activedescendant={keys.active >= 0 ? `${id}-${keys.active}` : undefined}
          onChange={(e) => {
            setQuery(e.target.value);
            keys.setActive(e.target.value.trim() ? 0 : -1);
          }}
          onKeyDown={keys.onKeyDown}
          placeholder={placeholder}
          className="min-h-11 w-full rounded-[9px] border border-line-strong bg-surface py-2 pl-9 pr-3 text-base placeholder:text-muted disabled:opacity-50 sm:min-h-10 sm:text-sm"
        />
      </div>
      {!disabled && (
        <ul ref={listRef} id={`${id}-list`} role="listbox" aria-label={label} className="m-0 max-h-64 list-none overflow-y-auto rounded-[10px] border border-line p-1">
          {shown.map((o, i) => (
            <li key={o.value} id={`${id}-${i}`} role="option" aria-selected={o.value === value}>
              <button
                type="button"
                tabIndex={-1}
                data-active={i === keys.active}
                onClick={() => pick(o)}
                className={cn(
                  'flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-canvas',
                  o.value === value && 'bg-accent-soft dark:bg-line',
                  i === keys.active && 'bg-canvas ring-2 ring-inset ring-accent',
                )}
              >
                <span className="min-w-0">
                  <span className="block font-medium">{o.label}</span>
                  {o.hint && <span className="block text-xs text-muted">{o.hint}</span>}
                </span>
                {o.value === value && <Check className="size-4 shrink-0 text-accent" aria-hidden />}
              </button>
            </li>
          ))}
          {results.length === 0 && <li className="p-3 text-sm text-muted">{emptyText}</li>}
        </ul>
      )}
    </div>
  );
}

/**
 * Free-text input with suggestions that appear as you type. Pick one with a tap or the arrow keys and Enter;
 * anything else typed is kept as is. `onCommit` fires on pick and on blur.
 */
export function SuggestInput({
  suggestions,
  value,
  onCommit,
  label,
  placeholder,
  className,
}: {
  suggestions: readonly { value: string; hint?: string }[];
  value: string;
  onCommit: (v: string) => void;
  label: string;
  placeholder?: string;
  className?: string;
}) {
  const id = useId();
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const matches = useMemo(() => {
    const q = text.trim().toLowerCase();
    if (q.length < 2) return [];
    const words = q.split(/\s+/);
    const hits = suggestions.filter((s) => words.every((w) => `${s.value} ${s.hint ?? ''}`.toLowerCase().includes(w)));
    // names starting with the query first
    return hits.sort((a, b) => Number(!a.value.toLowerCase().startsWith(q)) - Number(!b.value.toLowerCase().startsWith(q))).slice(0, 8);
  }, [suggestions, text]);
  const show = open && matches.length > 0 && !(matches.length === 1 && matches[0]!.value === text);

  const pick = (v: string) => {
    setText(v);
    setOpen(false);
    onCommit(v);
  };

  return (
    <div className={cn('relative', className)}>
      <input
        role="combobox"
        aria-label={label}
        aria-expanded={show}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={show ? `${id}-${active}` : undefined}
        value={text}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          if (text.trim() !== value) onCommit(text.trim());
        }}
        onKeyDown={(e) => {
          if (!show) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((i) => (i + 1) % matches.length);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((i) => (i - 1 + matches.length) % matches.length);
          } else if (e.key === 'Enter') {
            e.preventDefault();
            pick(matches[active]!.value);
          } else if (e.key === 'Escape') setOpen(false);
        }}
        className="min-h-11 w-full rounded-[9px] border border-line-strong bg-surface px-3 py-2 text-base placeholder:text-muted sm:min-h-10 sm:text-sm"
      />
      {show && (
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label={`${label} suggestions`}
          className="absolute left-0 right-0 top-full z-30 m-0 mt-1 list-none rounded-xl border border-line bg-surface p-1 shadow-lg"
        >
          {matches.map((m, i) => (
            <li
              key={m.value}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(m.value);
              }}
              className={cn('flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 text-sm', i === active && 'bg-canvas')}
            >
              <span className="font-medium">{m.value}</span>
              {m.hint && <span className="shrink-0 text-xs text-muted">{m.hint}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
