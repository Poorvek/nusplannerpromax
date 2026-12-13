import { requirementProgress, suggestedCategory, type CurriculumData } from '@plannerpromax/curriculum';
import type { Plan } from '@plannerpromax/domain';
import { useMemo } from 'react';
import { cn } from '@/lib/utils';

/** A programme the student is filling: the major, or a minor, second major or specialisation. */
export interface Ring {
  key: string;
  name: string;
  target: number;
  have: number;
  /** Courses that count for it: listed codes for a minor or specialisation, categories for the major. */
  codes?: string[];
  categories?: string[];
}

const COLOURS = ['var(--color-accent)', '#3446a8', 'var(--color-good)', '#8a4fb8'];

/** The major's units and each programme's, from the plan's progress. */
export function useRings(data: CurriculumData | null, plan: Plan): Ring[] {
  return useMemo(() => {
    const p = data ? requirementProgress(data, plan) : null;
    if (!p) return [];
    const majorReq = p.degree.requirements.find((r) => r.units && r.categories.includes('CORE'));
    const major = majorReq && p.units.find((u) => u.id === majorReq.id);
    return [
      ...(major ? [{ key: 'major', name: 'Major', target: major.target, have: major.done + major.planned, categories: majorReq!.categories }] : []),
      ...p.parts
        .filter((x) => x.units)
        .map((x) => ({
          key: x.key,
          name: `${x.kind}: ${x.name}`,
          target: x.units!,
          have: x.doneUnits + x.plannedUnits,
          codes: [...new Set([...x.groups.flatMap((g) => g.codes), ...x.baskets.flatMap((b) => b.codes)])],
        })),
    ];
  }, [data, plan]);
}

/** Whether adding this course would count for the ring. */
export function ringTakes(ring: Ring, code: string, data: CurriculumData | null, plan: Plan): boolean {
  return ring.codes ? ring.codes.includes(code) : !!ring.categories?.includes(suggestedCategory(data, plan, code));
}

function Donut({ part, extra, colour }: { part: number; extra: number; colour: string }) {
  const r = 9;
  const c = 2 * Math.PI * r;
  const arc = (f: number) => `${Math.max(0, Math.min(1, f)) * c} ${c}`;
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden className="shrink-0 -rotate-90">
      <circle cx="12" cy="12" r={r} fill="none" stroke="currentColor" strokeOpacity={0.12} strokeWidth="4" />
      <circle
        cx="12"
        cy="12"
        r={r}
        fill="none"
        stroke={colour}
        strokeOpacity={0.35}
        strokeWidth="4"
        strokeDasharray={arc(part + extra)}
        className="transition-[stroke-dasharray] duration-300"
      />
      <circle cx="12" cy="12" r={r} fill="none" stroke={colour} strokeWidth="4" strokeDasharray={arc(part)} className="transition-[stroke-dasharray] duration-300" />
    </svg>
  );
}

/**
 * How much of each programme is still to pick, while choosing a course. Hover or focus a ring for what's left;
 * a course under the pointer shows the slice it would fill. Tapping a ring lists only its courses.
 */
export function ProgressRings({
  rings,
  gain,
  active,
  onSelect,
}: {
  rings: Ring[];
  /** Units the hovered course would add, by ring key. */
  gain: Record<string, number>;
  active: string | null;
  onSelect: (key: string | null) => void;
}) {
  if (rings.length === 0) return null;
  return (
    <div role="group" aria-label="What's left to pick" className="flex flex-wrap items-center gap-1.5">
      {rings.map((r, i) => {
        const left = Math.max(0, r.target - r.have);
        const open = active === r.key || (gain[r.key] ?? 0) > 0;
        return (
          <button
            key={r.key}
            type="button"
            aria-pressed={active === r.key}
            aria-label={`${r.name}: ${left}u left. Show only its courses`}
            onClick={() => onSelect(active === r.key ? null : r.key)}
            className={cn(
              'group flex min-h-9 items-center rounded-full border bg-surface p-1 text-xs transition-colors',
              active === r.key ? 'border-accent' : 'border-line hover:border-line-strong',
            )}
          >
            <Donut part={r.have / r.target} extra={(gain[r.key] ?? 0) / r.target} colour={COLOURS[i % COLOURS.length]!} />
            <span
              className={cn(
                'grid transition-[grid-template-columns,opacity] duration-300 ease-out group-hover:grid-cols-[1fr] group-hover:opacity-100 group-focus-visible:grid-cols-[1fr] group-focus-visible:opacity-100',
                open ? 'grid-cols-[1fr] opacity-100' : 'grid-cols-[0fr] opacity-0',
              )}
            >
              <span className="overflow-hidden whitespace-nowrap">
                <span className="px-1.5">
                  <b className="font-semibold">{r.name.replace(/^Specialisation: /, '')}</b> · {left ? `${left}u left` : 'done'}
                </span>
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
