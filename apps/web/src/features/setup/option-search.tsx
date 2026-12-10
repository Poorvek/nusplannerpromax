import type { AdditionalProgramme } from '@plannerpromax/curriculum';
import { Check, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Input } from '@/components/ui/field';
import { abbreviations } from '@/lib/abbreviations';
import { cn } from '@/lib/utils';

/** Languages with their own track in the Language Studies minor (Centre for Language Studies). */
const LANGUAGE_MINOR = 'minor-language-studies';
const LANGUAGES = ['Arabic', 'Bahasa Indonesia', 'Chinese', 'French', 'German', 'Hindi', 'Japanese', 'Korean', 'Malay', 'Spanish', 'Thai', 'Vietnamese'];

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
  const show = browse || query.trim().length > 0;
  const q = query.trim().toLowerCase();
  // "japanese" should also find the Language Studies minor, where each language is a track.
  const language = q.length >= 3 ? LANGUAGES.find((l) => l.toLowerCase().startsWith(q) || q.startsWith(l.toLowerCase())) : undefined;
  const hasLanguageMinor = options.some((o) => o.id === LANGUAGE_MINOR);
  const results = useMemo(() => {
    const list = q
      ? options.filter((o) => (language && o.id === LANGUAGE_MINOR) || `${o.name} ${o.faculty ?? ''} ${abbreviations(o.name).join(' ')}`.toLowerCase().includes(q))
      : options;
    return list.slice(0, 40);
  }, [options, q, language]);
  const chosen = options.filter((o) => selected.includes(o.id));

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
        onChange={(e) => setQuery(e.target.value)}
        placeholder={`Search ${options.length} options by name, short name or faculty`}
        aria-label={`Search ${label.toLowerCase()}`}
      />
      {!show && (
        <button type="button" onClick={() => setBrowse(true)} className="self-start text-[13px] font-medium text-accent hover:underline">
          Browse all {options.length}
        </button>
      )}
      {show && (
        <ul className="m-0 max-h-64 list-none overflow-y-auto rounded-[10px] border border-line p-1" aria-label={`${label} results`}>
          {results.map((o) => {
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
                    if (!on) {
                      setQuery('');
                      setBrowse(false);
                    }
                  }}
                  className={cn(
                    'flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-canvas disabled:opacity-50',
                    on && 'bg-accent-soft',
                  )}
                >
                  <span className="min-w-0">
                    <span className="block font-medium">
                      {o.name}
                      {language && o.id === LANGUAGE_MINOR && ` (${language} track)`}
                    </span>
                    <span className="block text-xs text-muted">
                      {o.faculty ?? 'NUS'}
                      {o.minimumUnits ? ` · ${o.minimumUnits} units` : ''}
                    </span>
                  </span>
                  {on && <Check className="size-4 shrink-0 text-accent" aria-hidden />}
                </button>
              </li>
            );
          })}
          {language && !hasLanguageMinor && (
            <li className="p-3 text-[13px] text-muted">
              Learning {language}?
              <br />
              It’s a track in the Language Studies minor.
            </li>
          )}
          {results.length === 0 && !language && <li className="p-3 text-sm text-muted">Nothing matches “{query}”.</li>}
        </ul>
      )}
    </div>
  );
}
