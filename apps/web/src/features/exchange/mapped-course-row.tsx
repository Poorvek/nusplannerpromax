import { convertCredits, hostCourses, isRejected, switchToBackup, totalHostCredits, type CreditRate, type PlanModule } from '@plannerpromax/domain';
import { ChevronDown, ExternalLink, Replace, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { categoryChoice, ChipGroup, ChipToggles, ChoiceField } from '@/components/ui/pickers';

const STATUSES = [
  ['draft', 'Draft'],
  ['submitted', 'Submitted'],
  ['approved', 'Approved'],
  ['rejected', 'Rejected'],
] as const;
const COMMON_UNITS = [2, 4, 5, 6, 8];
const CATEGORY_LABELS: Record<string, string> = { UE: 'UE', CORE: 'Major', COMMON: 'Common core' };
export const categoryLabel = (c: string) => CATEGORY_LABELS[c] ?? c.replace(/^(GE|NUSC)-/, '$1 ');

/** Placeholder codes for host courses that map to no exact NUS course, such as "CS4xxx". */
export const UNLISTED_PREFIX = 'UNLISTED-';
export const isUnlisted = (m: PlanModule) => m.code.startsWith(UNLISTED_PREFIX);
const fmt = (n: number) => String(Math.round(n * 100) / 100);
const MAX_EXTRAS = 4;
const toCredits = (v: string) => (v === '' ? null : Math.max(0, Number(v)));

/** The first https address in the texts. Nothing else is ever made into a link. */
function courseLink(texts: string[]): string | null {
  for (const text of texts) {
    for (const [, found] of text.matchAll(/(?:^|[\s(<[])(https:\/\/[^\s<>"]+)/gi)) {
      // Punctuation that ends a sentence or closes a bracket is not part of the address.
      const trimmed = found!.replace(found!.includes('(') ? /[.,;:!?'\]]+$/ : /[.,;:!?'\])]+$/, '');
      try {
        return new URL(trimmed).href;
      } catch {
        // Not an address after all.
      }
    }
  }
  return null;
}

/** One mapped exchange course: the host side, its converted value, and the NUS side the student can change. */
export function MappedCourseRow({
  m,
  rate,
  systemLabel,
  categories,
  names,
  programmes,
  edit,
  onRemove,
  onChangeCourse,
  focusHost,
  inline,
  sharesHost,
}: {
  m: PlanModule;
  /** The semester's conversion rate, or null when none is entered yet. */
  rate: CreditRate | null;
  systemLabel: string;
  /** Another NUS course names the same host course, so this one doesn't need all of its units. */
  sharesHost?: boolean;
  /** Put the cursor in the host course field, e.g. right after the course was added. */
  focusHost?: boolean;
  /** Inside a row that already names the course: no border and no title. */
  inline?: boolean;
  /** "Counts as" choices: UE and the categories in this plan. */
  categories: string[];
  /** Full names for categories, where the degree gives them. */
  names?: Record<string, string>;
  /** Minors, second majors and specialisations in the plan, as "Minor: Management". */
  programmes?: string[];
  edit: (reason: string, fn: (m: PlanModule) => void) => void;
  onRemove: () => void;
  onChangeCourse: () => void;
}) {
  const name = m.mappedAs || m.code;
  const converted = convertCredits(totalHostCredits(m), rate);
  const extras = m.hostExtras ?? [];
  const link = courseLink([m.note, ...hostCourses(m).map((c) => c.name)]);
  const editExtras = (reason: string, fn: (list: NonNullable<PlanModule['hostExtras']>) => void) =>
    edit(reason, (x) => {
      const list = [...(x.hostExtras ?? [])];
      fn(list);
      if (list.length) x.hostExtras = list;
      else delete x.hostExtras;
    });
  const suggestion = converted && converted.rounded > 0 && !COMMON_UNITS.includes(converted.rounded) ? converted.rounded : null;
  const unitValues = [...COMMON_UNITS, ...(suggestion === null ? [] : [suggestion])].sort((a, b) => a - b);
  const [otherPicked, setOther] = useState(false);
  const other = otherPicked || !unitValues.includes(m.units);
  const setUnits = (u: number) => u !== m.units && edit(`Set NUS units for ${name}`, (x) => void (x.units = u));

  const Wrap = inline ? 'div' : 'li';

  return (
    <Wrap className={inline ? 'flex flex-col gap-3' : 'flex flex-col gap-3 rounded-xl border border-line p-3'}>
      <div className={inline ? 'flex justify-end' : 'flex items-start justify-between gap-2'}>
        {!inline && (
          <div className="min-w-0 text-[13px]">
            <b className="block">{name}</b>
            <span className="text-muted">
              {m.mappedAs && !isUnlisted(m) ? `${m.code} · ` : ''}
              {m.units}u · {names?.[m.category] ?? categoryLabel(m.category)}
            </span>
          </div>
        )}
        <div className="flex shrink-0 items-center">
          <Button variant="ghost" onClick={onChangeCourse} aria-label={`Change NUS course for ${name}`}>
            <Replace aria-hidden /> <span className="max-sm:sr-only">Change</span>
          </Button>
          <Button variant="ghost" size="icon" aria-label={`Remove ${name}`} onClick={onRemove}>
            <Trash2 aria-hidden />
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_140px]">
        <Field label="Host course">
          <Input
            autoFocus={focusHost}
            key={m.hostCourse}
            defaultValue={m.hostCourse}
            placeholder="Code and title"
            onBlur={(e) => e.target.value.trim() !== m.hostCourse && edit(`Set host course for ${name}`, (x) => void (x.hostCourse = e.target.value.trim()))}
          />
        </Field>
        <Field label={`Host credits (${systemLabel})`}>
          <Input
            type="number"
            min={0}
            step={0.5}
            inputMode="decimal"
            key={m.hostCredits ?? ''}
            defaultValue={m.hostCredits ?? ''}
            onBlur={(e) => {
              const v = toCredits(e.target.value);
              if (v !== m.hostCredits) edit(`Set host credits for ${name}`, (x) => void (x.hostCredits = v));
            }}
          />
        </Field>
      </div>
      {extras.map((extra, i) => (
        <div key={i} className="grid grid-cols-[minmax(0,1fr)_84px_auto] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_140px_auto]">
          <Input
            key={`name-${extra.name}`}
            aria-label={`Host course ${i + 2} for ${name}`}
            defaultValue={extra.name}
            placeholder="Code and title"
            maxLength={1000}
            onBlur={(e) => {
              const v = e.target.value.trim();
              if (v !== extra.name) editExtras(`Set host course for ${name}`, (list) => void (list[i] = { ...list[i]!, name: v }));
            }}
          />
          <Input
            key={`credits-${extra.credits}`}
            type="number"
            min={0}
            step={0.5}
            inputMode="decimal"
            aria-label={`Credits for host course ${i + 2} of ${name}`}
            defaultValue={extra.credits ?? ''}
            placeholder="Credits"
            onBlur={(e) => {
              const v = toCredits(e.target.value);
              if (v !== extra.credits) editExtras(`Set host credits for ${name}`, (list) => void (list[i] = { ...list[i]!, credits: v }));
            }}
          />
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Remove host course ${i + 2} for ${name}`}
            onClick={() => editExtras(`Removed a host course for ${name}`, (list) => void list.splice(i, 1))}
          >
            <X aria-hidden />
          </Button>
        </div>
      ))}
      {(extras.length < MAX_EXTRAS || link) && (
        <div className="-my-1 flex flex-wrap items-center justify-between gap-x-4 text-[13px]">
          {extras.length < MAX_EXTRAS && (
            <button
              type="button"
              onClick={() => editExtras(`Added a host course for ${name}`, (list) => void list.push({ name: '', credits: null }))}
              className="min-h-9 text-muted underline-offset-2 hover:text-accent hover:underline"
            >
              Add another host course
            </button>
          )}
          {link && (
            <a href={link} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-1 font-medium text-accent underline-offset-2 hover:underline">
              Course page <ExternalLink className="size-3.5" aria-hidden />
            </a>
          )}
        </div>
      )}
      {converted && (
        <div className="-mt-1 text-[13px] text-muted">
          <p className="m-0">{fmt(converted.rounded)}u at NUS, rounded up</p>
          {converted.rounded !== m.units && !sharesHost && (
            <button type="button" onClick={() => setUnits(converted.rounded)} className="min-h-9 font-medium text-warn underline underline-offset-2">
              You have {m.units}u. Use {fmt(converted.rounded)}u
            </button>
          )}
        </div>
      )}

      <ChoiceField label="NUS units">
        <div className="flex flex-wrap items-center gap-1.5">
          <ChipGroup
            label={`NUS units for ${name}`}
            size="sm"
            options={[...unitValues.map((u) => ({ value: String(u), label: u === suggestion ? `${fmt(u)}u (converted)` : `${u}u` })), { value: 'other', label: 'Other' }]}
            value={other ? 'other' : String(m.units)}
            onChange={(v) => {
              if (v === 'other') return setOther(true);
              setOther(false);
              setUnits(Number(v));
            }}
          />
          {other && (
            <Input
              type="number"
              min={0}
              max={40}
              step={0.5}
              inputMode="decimal"
              aria-label={`Other NUS units for ${name}`}
              className="w-20"
              key={m.units}
              defaultValue={m.units}
              onBlur={(e) => e.target.value !== '' && setUnits(Math.min(40, Math.max(0, Number(e.target.value))))}
            />
          )}
        </div>
      </ChoiceField>

      <ChoiceField label="Counts as">
        <ChipGroup
          label={`What ${name} counts as`}
          size="sm"
          options={categories.map((c) => (names?.[c] ? categoryChoice(c, names[c]) : { value: c, label: categoryLabel(c) }))}
          value={m.category}
          onChange={(c) => edit(`Counted ${name} as ${categoryLabel(c)}`, (x) => void (x.category = c))}
        />
      </ChoiceField>

      {programmes && programmes.length > 0 && (
        <ChoiceField label="Also counts for">
          <ChipToggles
            label={`Programmes ${name} also counts for`}
            options={programmes.map((p) => ({ value: p, label: p }))}
            value={m.programmes.filter((p) => programmes.includes(p))}
            onChange={(next) => edit(`Changed what ${name} also counts for`, (x) => void (x.programmes = [...x.programmes.filter((p) => !programmes.includes(p)), ...next]))}
          />
        </ChoiceField>
      )}

      <ChoiceField label="Status">
        <ChipGroup
          label={`Mapping status for ${name}`}
          size="sm"
          options={STATUSES.map(([v, l]) => ({ value: v, label: l }))}
          value={m.mappingStatus || 'draft'}
          onChange={(v) => edit(`Updated mapping for ${name}`, (x) => void (x.mappingStatus = v))}
        />
      </ChoiceField>

      {isRejected(m) && (
        <div className="flex flex-col items-start gap-2 rounded-[10px] bg-warn-soft px-3 py-2.5 text-[13px] text-warn">
          <p className="m-0">Not counted in your plan.</p>
          {m.hostFallback ? (
            <Button className="h-auto min-h-9 max-w-full whitespace-normal py-1.5 text-left" onClick={() => edit(`Switched ${name} to its backup`, switchToBackup)}>
              Use backup: {m.hostFallback}
            </Button>
          ) : (
            <p className="m-0">Enter another host course above, then set it back to Draft.</p>
          )}
        </div>
      )}

      <details className="group rounded-[10px] border border-line">
        <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 px-3 text-[13px] font-medium [&::-webkit-details-marker]:hidden">
          More
          <ChevronDown className="size-4 text-muted transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="flex flex-col gap-3 border-t border-line p-3">
          <Field label="Unlisted NUS equivalent" hint={'For a mapping with no exact NUS course, like CS4xxx.\nLeave empty if it maps to the course above.'}>
            <Input
              key={m.mappedAs ?? ''}
              defaultValue={m.mappedAs ?? ''}
              placeholder="e.g. CS4xxx"
              maxLength={200}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v !== (m.mappedAs ?? '')) edit(`Set NUS equivalent for ${name}`, (x) => (v ? (x.mappedAs = v) : delete x.mappedAs));
              }}
            />
          </Field>
          <Field label="Fallback">
            <Input
              key={m.hostFallback}
              defaultValue={m.hostFallback}
              placeholder="Backup host course if this one falls through"
              onBlur={(e) => e.target.value.trim() !== m.hostFallback && edit(`Set fallback for ${name}`, (x) => void (x.hostFallback = e.target.value.trim()))}
            />
          </Field>
        </div>
      </details>
    </Wrap>
  );
}
