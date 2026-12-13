import type { AdditionalProgramme } from '@plannerpromax/curriculum';
import { Check, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Input } from '@/components/ui/field';
import { abbreviations } from '@/lib/abbreviations';
import { cn } from '@/lib/utils';

/** Languages taught as minor tracks, for a hint when someone looks for one among second majors. */
const LANGUAGES = ['Arabic', 'Bahasa Indonesia', 'Chinese', 'French', 'German', 'Hindi', 'Japanese', 'Korean', 'Malay', 'Spanish', 'Thai', 'Vietnamese'];

const haystack = (o: AdditionalProgramme) => `${o.name} ${o.faculty ?? ''} ${abbreviations(o.name).join(' ')}`.toLowerCase();

/** Search-and-tick list for second majors and minors. Works the same with touch and keyboard. */
export function ProgrammeSearch({
  label,
  options,
  selected,
  onToggle,
  max = 3,
}: {
  label: string;
  options: AdditionalProgramme[];
  selected: string[];
  onToggle: (id: string) => void;
  max?: number;
}) {
  const [query, setQuery] = useState('');
  const [browse, setBrowse] = useState(false);
  // An umbrella programme (Language Studies) opens to its tracks instead of being picked itself.
  const [opened, setOpened] = useState<string | null>(null);
  const show = browse || query.trim().length > 0;
  const q = query.trim().toLowerCase();
  const tracksOf = useMemo(() => {
    const m = new Map<string, AdditionalProgramme[]>();
    for (const o of options) if (o.parentId) m.set(o.parentId, [...(m.get(o.parentId) ?? []), o]);
    return m;
  }, [options]);
  // Tracks matching the search, by umbrella: searching "japanese" opens Language Studies at its Japanese track.
  const trackHits = useMemo(() => {
    const m = new Map<string, AdditionalProgramme[]>();
    if (q) for (const o of options) if (o.parentId && haystack(o).includes(q)) m.set(o.parentId, [...(m.get(o.parentId) ?? []), o]);
    return m;
  }, [options, q]);
  const results = useMemo(() => options.filter((o) => !o.parentId && (!q || haystack(o).includes(q) || trackHits.has(o.id))).slice(0, 40), [options, q, trackHits]);
  const total = options.filter((o) => !o.parentId).length;
  const language = q.length >= 3 && trackHits.size === 0 ? LANGUAGES.find((l) => l.toLowerCase().startsWith(q) || q.startsWith(l.toLowerCase())) : undefined;
  const chosen = options.filter((o) => selected.includes(o.id));
  const id = useId();
  const listRef = useRef<HTMLUListElement>(null);
  // Arrow keys highlight a row of the list while focus stays in the search box; Enter ticks it.
  const [active, setActive] = useState(-1);
  const rows = () => [...(listRef.current?.querySelectorAll<HTMLButtonElement>('li > button:not(:disabled)') ?? [])];
  useEffect(() => {
    rows().forEach((b, i) => {
      b.id = `${id}-${i}`;
      b.tabIndex = -1;
      b.toggleAttribute('data-active', i === active);
    });
    if (active >= 0) rows()[active]?.scrollIntoView?.({ block: 'nearest' });
  });
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const n = rows().length;
    if (!show || n === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((active + 1) % n);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(active <= 0 ? n - 1 : active - 1);
    } else if (e.key === 'Enter' && active >= 0 && active < n) {
      e.preventDefault();
      rows()[active]!.click();
    } else if (e.key === 'Escape') setActive(-1);
  };
  const reset = () => {
    setActive(-1);
    setQuery('');
    setBrowse(false);
    setOpened(null);
  };

  const row = (o: AdditionalProgramme, nested = false) => {
    const on = selected.includes(o.id);
    const full = !on && selected.length >= max;
    return (
      <li key={o.id}>
        <button
          type="button"
          disabled={full}
          aria-pressed={on}
          onClick={() => {
            onToggle(o.id);
            if (!on) reset();
          }}
          className={cn(
            'flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-canvas disabled:opacity-50 data-[active]:bg-canvas data-[active]:ring-2 data-[active]:ring-inset data-[active]:ring-accent',
            nested && 'pl-6',
            on && 'bg-accent-soft dark:bg-line',
          )}
        >
          <span className="flex min-w-0 items-baseline gap-2.5">
            {nested && <span className="size-1.5 shrink-0 -translate-y-0.5 rounded-full bg-muted" aria-hidden />}
            <span className="min-w-0">
              <span className="block font-medium">{nested ? o.track : o.name}</span>
              <span className="block text-xs text-muted">
                {o.track ? `${o.track} track` : (o.faculty ?? 'NUS')}
                {o.minimumUnits ? ` · ${o.minimumUnits} units` : ''}
              </span>
            </span>
          </span>
          {on && <Check className="size-4 shrink-0 text-accent dark:text-ink" aria-hidden />}
        </button>
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="text-[13px] font-medium">{label}</span>
      {chosen.length > 0 && (
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
          {chosen.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                onClick={() => onToggle(o.id)}
                className="flex min-h-9 items-center gap-1.5 rounded-full bg-accent-soft px-3 text-[13px] font-medium text-accent"
                aria-label={`Remove ${o.name}`}
              >
                {o.name}
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Input
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(e.target.value.trim() ? 0 : -1);
        }}
        onKeyDown={onKeyDown}
        role="combobox"
        aria-expanded={show}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={show && active >= 0 ? `${id}-${active}` : undefined}
        placeholder={`Search ${total} options by name, short name or faculty`}
        aria-label={`Search ${label.toLowerCase()}`}
      />
      {!show && (
        <button type="button" onClick={() => setBrowse(true)} className="self-start text-[13px] font-medium text-accent hover:underline">
          Browse all {total}
        </button>
      )}
      {show && (
        <ul ref={listRef} id={`${id}-list`} className="m-0 max-h-64 list-none overflow-y-auto rounded-[10px] border border-line p-1" aria-label={`${label} results`}>
          {results.map((o) => {
            const tracks = tracksOf.get(o.id);
            if (!tracks) return row(o);
            const hits = trackHits.get(o.id);
            const open = opened === o.id || !!hits;
            const listed = opened === o.id ? tracks : (hits ?? tracks);
            return (
              <li key={o.id}>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpened(open ? null : o.id)}
                  className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-canvas data-[active]:bg-canvas data-[active]:ring-2 data-[active]:ring-inset data-[active]:ring-accent"
                >
                  <span className="min-w-0">
                    <span className="block font-medium">{o.name}</span>
                    <span className="block text-xs text-muted">Choose one of {tracks.length} languages</span>
                  </span>
                </button>
                {open && <ul className="m-0 list-none p-0">{listed.map((t) => row(t, true))}</ul>}
              </li>
            );
          })}
          {language && (
            <li className="p-3 text-[13px] text-muted">
              Learning {language}?
              <br />
              It’s a Language Studies minor track, under Minors.
            </li>
          )}
          {results.length === 0 && !language && <li className="p-3 text-sm text-muted">Nothing matches “{query}”.</li>}
        </ul>
      )}
    </div>
  );
}
