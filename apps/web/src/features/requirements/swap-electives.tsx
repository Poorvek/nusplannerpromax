import type { ProgrammeProgress, RequirementProgress } from '@plannerpromax/curriculum';
import { semesterIndex, type Plan, type PlanModule, type Semester } from '@plannerpromax/domain';
import { ArrowLeftRight, ChevronDown } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

/** Planned unrestricted electives the student could give up for a programme: not taken yet, and not needed anywhere else. */
export function swappableElectives(plan: Plan, semesters: Semester[], progress: Pick<RequirementProgress, 'parts' | 'compulsory'>): PlanModule[] {
  const at = (sem: string) => semesterIndex(semesters, sem);
  const lists = [...progress.compulsory, ...progress.parts.flatMap((p) => [...p.groups, ...p.baskets])];
  const needed = new Set(lists.flatMap((l) => [...l.codes, ...l.matched]));
  const programmes = new Set(progress.parts.map((p) => `${p.kind}: ${p.name}`));
  return plan.modules
    .filter(
      (m) => m.category === 'UE' && !m.final && !m.grade && !m.exchange && at(m.sem) >= at(plan.currentSem) && !needed.has(m.code) && !m.programmes.some((p) => programmes.has(p)),
    )
    .sort((a, b) => at(a.sem) - at(b.sem));
}

/** What a programme still needs: the lists that are short, or any of its courses when only units are missing. */
export function stillNeeded(p: ProgrammeProgress): { label: string; codes: string[] } {
  const lists = [...p.groups, ...p.baskets];
  const short = lists.filter((l) => l.status === 'missing' && l.codes.length > 0);
  const codes = [...new Set((short.length ? short : lists).flatMap((l) => l.codes))];
  return { label: short.length === 1 ? `${p.name}: ${short[0]!.name}` : p.name, codes };
}

/** Planned electives that could make way for this programme's courses. Nothing changes until the replacement is picked. */
export function SwapElectives({ electives, semesters, onSwap }: { electives: PlanModule[]; semesters: Semester[]; onSwap: (m: PlanModule) => void }) {
  return (
    <details open={electives.length <= 3} className="group rounded-[10px] bg-ink/5 px-3 text-[13px]">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
        <ArrowLeftRight className="size-4 shrink-0 text-accent" aria-hidden />
        <span className="min-w-0 flex-1 font-medium">Swap a picked elective</span>
        <span className="text-muted">{electives.length}</span>
        <ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <ul className="m-0 list-none p-0 pb-1">
        {electives.map((m) => (
          <li key={m.id} className="flex min-h-11 items-center gap-2 border-t border-line py-1.5">
            <span className="min-w-0 flex-1">
              <b>{m.code}</b> <span className="text-muted">{m.title}</span>
              <span className="block text-xs text-muted">{semesters.find((s) => s.id === m.sem)?.label ?? m.sem}</span>
            </span>
            <Badge>UE</Badge>
            <button type="button" onClick={() => onSwap(m)} aria-label={`Swap ${m.code}`} className="min-h-9 shrink-0 rounded-lg px-2 font-medium text-accent hover:bg-accent-soft">
              Swap
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
