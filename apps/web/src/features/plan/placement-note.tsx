import type { PlanModule } from '@plannerpromax/domain';
import { ArrowRight, CalendarDays, ExternalLink } from 'lucide-react';
import type { ReactNode } from 'react';

/** Every one of these comes first, so say "and": a comma alone could mean "or". */
const both = (codes: string) => new Intl.ListFormat('en-GB').format(codes.split(/, | and /));

const TAG = 'inline-flex min-h-7 items-center gap-1.5 rounded-full border border-line bg-surface px-2.5';

/** The planner's reasons for a move, in the student's words. */
const WHY: Record<string, string> = {
  'not offered then': 'Not offered that semester',
  'a later course needs it sooner': 'Another course needs it earlier',
  'no space': 'That semester was full',
  'already past': 'That semester has passed',
  'not free': 'That semester isn’t free',
};

/**
 * Why a course sits where it does, as tags instead of a paragraph. The plan keeps the reason as sentences,
 * so the known ones are read back from there and anything else shows as written.
 */
export function PlacementNote({ m, semLabel, hideAfter }: { m: PlanModule; semLabel: string; hideAfter?: boolean }) {
  const tags: ReactNode[] = [];
  const rest: string[] = [];
  for (const part of m.placementNote.split(/\.(?:\s+|$)/).filter(Boolean)) {
    const moved = /^Moved from (.+?) (?:\((.+)\)|to come after its prerequisites)$/.exec(part);
    const after = /^Placed after (.+)$/.exec(part);
    const only = /^Only offered in (.+)$/.exec(part);
    if (moved) {
      // The courses it needs are named by the tree, or by the next tag.
      const why = moved[2] ? (WHY[moved[2]] ?? moved[2]) : hideAfter ? 'Needs other courses first' : '';
      tags.push(
        <span className={TAG}>
          Moved <s>{moved[1]}</s>
          <ArrowRight className="size-3.5" aria-label="moved to" />
          <b className="text-ink">{semLabel}</b>
        </span>,
      );
      if (why) tags.push(<span className={TAG}>{why}</span>);
    } else if (after) {
      // The prerequisite tree above already names these.
      if (!hideAfter)
        tags.push(
          <span className={`${TAG} flex-wrap`}>
            Needs <b className="text-ink">{both(after[1]!)}</b> first
          </span>,
        );
    } else if (only)
      tags.push(
        <span className={TAG}>
          <CalendarDays className="size-3.5" aria-hidden />
          {only[1]![0]!.toUpperCase() + only[1]!.slice(1)} only
        </span>,
      );
    // The badge beside the units already says so.
    else if (part !== 'Placed by you' && part !== 'Placed where it fits') rest.push(part);
  }
  // Imported or shared plans carry this link, so only web links are shown.
  if (/^https?:\/\//i.test(m.placementSource))
    tags.push(
      <a href={m.placementSource} target="_blank" rel="noreferrer" className={`${TAG} text-accent`}>
        Source <ExternalLink className="size-3.5" aria-hidden />
      </a>,
    );
  if (!tags.length && !rest.length) return null;
  return (
    <div className="flex flex-col gap-1.5 text-xs text-muted">
      {rest.map((x) => (
        <span key={x} className="text-[13px]">
          {x}.
        </span>
      ))}
      {tags.length > 0 && (
        <ul aria-label="Why it’s here" className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {tags.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
