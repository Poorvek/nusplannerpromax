import {
  exemptCourse,
  gradePoint,
  isPendingResult,
  isRejected,
  isSpecialResult,
  LETTER_GRADES,
  newModule,
  RESULT_GRADES,
  SPECIAL_RESULTS,
  type Internship,
  type Issue,
  type PlanModule,
  type ResultGrade,
  type Slot,
} from '@plannerpromax/domain';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { AlertCircle, AlertTriangle, ChevronDown, MoreHorizontal, Plus } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { savePlan } from '@/components/toaster';
import { CourseActions } from './course-actions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PlanContext } from '@/lib/plan-context';
import { useUnneededSlots } from '@/lib/unneeded';
import { cn, newId } from '@/lib/utils';

export function resultLabel(m: PlanModule, hideGrades = false): string | null {
  if (isSpecialResult(m.grade)) return SPECIAL_RESULTS[m.grade];
  // A letter grade with S/U exercised shows as S (D or better) or U.
  if (m.final && m.su && m.grade !== 'S' && m.grade !== 'U') return (gradePoint(m.grade) ?? 0) >= 1 ? 'S' : 'U';
  if (m.final) return hideGrades && !['S', 'U', 'CS', 'CU'].includes(m.grade) ? 'Done' : m.grade || 'Done';
  if (m.su) return 'S/U';
  // CS/CU courses carry no GPA, so a target means nothing there.
  if (m.predicted && !hideGrades && m.grading === 'G') return `${m.predicted} target`;
  return null;
}

/** Records a final result on a course, the same way from the course sheet and the quick grade button. */
export function recordResult(x: PlanModule, g: ResultGrade): void {
  if (g === 'EXE') return exemptCourse(x);
  x.grade = g;
  x.final = g !== '' && !isPendingResult(g);
  // A letter grade keeps an S/U already chosen; "Keep grade" undoes it.
  x.su = g === 'S' || g === 'U' || (x.su && LETTER_GRADES.includes(g as (typeof LETTER_GRADES)[number]));
  if (x.su) x.suEligible = true;
  if (x.exchange) x.grading = 'EXCH';
  else if (!isSpecialResult(g)) x.grading = g === 'CS' || g === 'CU' ? 'CSU' : 'G';
  x.assumed = false;
}

/** Results a course can take: exchange and CS/CU-graded courses are only credited (CS/CU); S and U only where S/U is allowed. */
export const resultOptions = (m: PlanModule, csu?: boolean, su = true) =>
  RESULT_GRADES.filter((g) => g !== '' && !isSpecialResult(g) && (m.exchange || m.grading === 'CSU' || csu ? g === 'CS' || g === 'CU' : su || (g !== 'S' && g !== 'U')));

/** "+ Grade" beside something finished with no result, opening a small grade picker in place. */
export function GradePicker({ code, options, onPick, value }: { code: string; options: readonly string[]; onPick: (g: string) => void; value?: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div ref={box} className="relative shrink-0" onPointerDown={(e) => e.stopPropagation()}>
      <button
        type="button"
        aria-expanded={open}
        aria-label={value ? `Grade for ${code}: ${value}. Change` : `Add grade for ${code}`}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex min-h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold hover:bg-accent-soft',
          value ? 'border border-line text-ink' : 'border border-dashed border-accent/60 text-accent',
        )}
      >
        {value || (
          <>
            <Plus className="size-3.5" aria-hidden /> Grade
          </>
        )}
      </button>
      {open && (
        <div
          role="group"
          aria-label={`Grade for ${code}`}
          className="absolute right-0 top-full z-30 mt-1 grid w-max grid-cols-5 gap-1 rounded-xl border border-line bg-surface p-2 shadow-lg"
        >
          {options.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => {
                setOpen(false);
                onPick(g);
              }}
              className="min-h-9 min-w-10 rounded-lg border border-line px-2 text-[13px] font-semibold hover:border-accent hover:text-accent"
            >
              {g}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The grade picker for a course: records the result on the course. */
export function GradeButton({ m, csu, su }: { m: PlanModule; csu?: boolean; su?: boolean }) {
  const planId = useContext(PlanContext)?.plan.id;
  if (!planId) return null;
  return (
    <GradePicker
      code={m.code}
      options={resultOptions(m, csu, su)}
      onPick={(g) =>
        void savePlan(planId, `Recorded result for ${m.code}`, (d) => {
          const x = d.modules.find((y) => y.id === m.id);
          if (x) recordResult(x, g as ResultGrade);
        })
      }
    />
  );
}

/** Results an internship course can take: usually CS/CU, but some are letter graded. */
const INTERNSHIP_RESULTS = ['CS', 'CU', ...RESULT_GRADES.filter((g) => g !== '' && !isSpecialResult(g) && g !== 'CS' && g !== 'CU' && g !== 'S' && g !== 'U')];

/** Where a course came from. Cards show a quiet dot for suggestions only; the sheet and list name every kind. */
export function PlacementBadge({ m, card, showManual }: { m: PlanModule; card?: boolean; showManual?: boolean }) {
  if (m.final || (m.placement === 'manual' && !showManual)) return null;
  if (card) {
    return m.placement === 'suggested' ? (
      <span className="size-1.5 shrink-0 rounded-full bg-accent/50" title={m.placementNote || 'Suggested semester'} role="img" aria-label="Suggested semester" />
    ) : null;
  }
  const label = m.placement === 'official' ? 'Official' : m.placement === 'manual' ? 'Your pick' : 'Suggested';
  return (
    <Badge tone={m.placement === 'official' ? 'good' : m.placement === 'manual' ? 'neutral' : 'accent'} title={m.placementNote}>
      {label}
    </Badge>
  );
}

/** Quiet dotted tag for a course the setup guessed from the usual schedule. Same in the board, list and sheet. */
export function GuessBadge({ m }: { m: PlanModule }) {
  if (!m.assumed) return null;
  return (
    <Badge className="border border-dashed border-line-strong bg-transparent font-medium text-muted" title="We guessed you took this. Open it to check.">
      Guess
    </Badge>
  );
}

/** One marker per meaning, used on cards, the list, the banner and the sheet: red circle = problem, yellow triangle = check. */
export function IssueMark({ severity, className }: { severity: Issue['severity']; className?: string }) {
  const Icon = severity === 'error' ? AlertCircle : AlertTriangle;
  return <Icon className={cn('size-4 shrink-0', severity === 'error' ? 'text-bad' : 'text-warn', className)} aria-hidden />;
}

export function issueCounts(issues: Iterable<Issue>): { problems: number; checks: number } {
  let problems = 0;
  let checks = 0;
  for (const i of issues) {
    if (i.severity === 'error') problems++;
    else checks++;
  }
  return { problems, checks };
}

export interface FixItem {
  key: string;
  severity: Issue['severity'];
  /** Also tells one alert from another, so it carries every detail. */
  text: string;
  /** Shown instead of `text` when that is long. */
  brief?: string;
  /** Deep link such as /plan?open=<id>, /plan?show=<id>, /plan?sem=<id>, /plan?tray=1, /requirements#core or /#su. */
  href?: string;
  /** Used instead of `href` when the fix can happen in place (the board opens the course sheet). */
  onFix?: () => void;
}

export function linkTarget(href: string) {
  const [path = '', hash] = href.split('#');
  const [to = '/plan', query = ''] = path.split('?');
  const q = new URLSearchParams(query);
  const search: Record<string, string | number> = {};
  const open = q.get('open');
  const sem = q.get('sem');
  const show = q.get('show');
  const tab = q.get('tab');
  if (open) search.open = open;
  if (show) search.show = show;
  if (sem) search.sem = sem;
  if (tab) search.tab = tab;
  if (q.get('tray')) search.tray = 1;
  return { to: to as '/plan', search: search as never, hash };
}

export function FixButton({ item, label = 'Fix' }: { item: Pick<FixItem, 'href' | 'onFix' | 'text'>; label?: string }) {
  const cls = 'shrink-0';
  if (item.onFix || !item.href)
    return (
      <Button size="sm" className={cls} onClick={item.onFix} aria-label={`${label}: ${item.text}`}>
        {label}
      </Button>
    );
  return (
    <Button size="sm" asChild className={cls}>
      <Link {...linkTarget(item.href)} aria-label={`${label}: ${item.text}`}>
        {label}
      </Link>
    </Button>
  );
}

const problemsText = (n: number) => `${n} problem${n === 1 ? '' : 's'}`;
const checksText = (n: number) => `${n} to check`;

export function IssueBadge({ issues }: { issues: Issue[] | undefined }) {
  if (!issues?.length) return null;
  const { problems, checks } = issueCounts(issues);
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold" title={issues.map((i) => i.brief ?? i.message).join('\n')}>
      {problems > 0 && (
        <span className="inline-flex items-center gap-0.5 text-bad">
          <IssueMark severity="error" />
          <span className="sr-only">{problemsText(problems)}</span>
          {problems > 1 && <span aria-hidden>{problems}</span>}
        </span>
      )}
      {checks > 0 && (
        <span className="inline-flex items-center gap-0.5 text-warn">
          <IssueMark severity="warning" />
          <span className="sr-only">{checksText(checks)}</span>
          {checks > 1 && <span aria-hidden>{checks}</span>}
        </span>
      )}
    </span>
  );
}

/** One course as a tappable row. Opens its sheet for details, moves and swaps. */
/** Short names for what a course counts towards, for a tag on its row. */
const SHORT_TAG: Record<string, string> = { CORE: 'Major core', PE: 'Major elective', UE: 'UE', ID: 'ID', CD: 'CD', COMMON: 'Common core' };
/** Phone-width forms of long tags. */
const PHONE_TAG: Record<string, string> = {
  'Digital Literacy': 'Digital Lit.',
  'Data Literacy': 'Data Lit.',
  'Computing Ethics': 'Ethics',
  'Critique & Expression': 'Critique',
  'Cultures & Connections': 'Cultures',
  'Communities & Engagement': 'Communities',
  'Singapore Studies': 'Singapore',
};
const phoneTag = (tag: string) => PHONE_TAG[tag] ?? tag.split(' ')[0];

export function countsTag(category: string, names: Record<string, string>): string {
  return SHORT_TAG[category] ?? (names[category] ?? category).replace(/^GE · /, '');
}

export function ModuleRow({
  onReplace,
  m,
  units,
  tag,
  issues,
  onOpen,
  needsGrade,
  csu,
  su,
}: {
  m: PlanModule;
  units: number;
  /** What the course counts towards, e.g. "Major core" or a GE pillar. */
  tag?: string;
  issues?: Issue[];
  onOpen: () => void;
  onReplace?: () => void;
  needsGrade?: boolean;
  /** NUSMods grades this course CS/CU only. */
  csu?: boolean;
  /** The course can be S/U'd. */
  su?: boolean;
}) {
  const result = resultLabel(m, useContext(PlanContext)?.plan.hideGpa);
  return (
    <div
      className={cn(
        'flex min-h-11 w-full items-center gap-1 rounded-[10px] border bg-surface pr-1.5 text-[13px] hover:border-line-strong',
        issues?.some((i) => i.severity === 'error') ? 'border-bad/50' : issues?.length ? 'border-warn/50' : m.assumed ? 'border-dashed border-line-strong' : 'border-line',
      )}
    >
      {/* Phones: the title takes its own line and the tags wrap under it, so nothing is squeezed off the edge. */}
      <button type="button" onClick={onOpen} className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 px-2.5 py-2 text-left">
        <span className="min-w-0 basis-full sm:flex-1 sm:basis-44">
          <b>{m.mappedAs || m.code}</b> <span className="text-muted">{m.title}</span>
        </span>
        {tag && (
          // Never cut off: the title wraps instead. Phones show a short form ("Communities").
          <Badge className="shrink-0 whitespace-nowrap" title={`Counts towards ${tag}`}>
            {tag.length > 14 ? (
              <>
                <span className="sm:hidden">{phoneTag(tag)}</span>
                <span className="hidden sm:inline">{tag}</span>
              </>
            ) : (
              tag
            )}
          </Badge>
        )}
        {m.winter && <Badge className="shrink-0 whitespace-nowrap">Winter exchange</Badge>}
        {isRejected(m) && (
          <Badge tone="bad" className="shrink-0 whitespace-nowrap" title="The mapping was rejected, so it doesn’t count">
            Rejected
          </Badge>
        )}
        <IssueBadge issues={issues} />
        <PlacementBadge m={m} card />
        <GuessBadge m={m} />
        {result && <Badge className="shrink-0 whitespace-nowrap">{result}</Badge>}
        <span className="shrink-0 text-muted">{units}u</span>
      </button>
      {onReplace && <CourseActions course={m} onReplace={onReplace} />}
      {needsGrade && !m.final && !m.grade && <GradeButton m={m} csu={csu} su={su} />}
    </div>
  );
}

/** Empty elective and programme spaces: suggestions for a semester, not courses it must have. */
export const suggestionSpace = (x: Slot) => x.kind === 'elective' || x.kind === 'basket';

/** What a space is for, when it isn't the primary degree, e.g. "Minor". */
const spaceFor = (x: Slot) => (x.programme && x.programme !== 'Primary degree' ? x.programme.split(':')[0] : '');

/** A semester's suggested spaces in one tray. They never count in its units, and can move to any later semester. */
export function SuggestionTray({
  spaces,
  past,
  open,
  onToggle,
  children,
}: {
  spaces: readonly Slot[];
  /** A finished semester: its spaces are courses not filled in yet, not suggestions. */
  past?: boolean;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5 rounded-[10px] border-[1.5px] border-dashed border-line-dashed p-1.5 text-[13px] text-muted">
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-9 w-full items-center gap-2 rounded-lg px-1.5 text-left hover:text-accent">
        <span className="min-w-0 flex-1">
          <span className="font-medium text-ink">{past ? 'Not filled in' : 'Courses still to choose'}</span> · {spaces.length}
        </span>
        <ChevronDown className={cn('size-4 shrink-0 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      <div className={cn('grid transition-[grid-template-rows,opacity] duration-300 ease-out', open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')}>
        <div className="flex min-h-0 flex-col gap-1.5 overflow-hidden">
          <span className="px-1.5">
            {past
              ? 'Add what you took, or move it later.'
              : 'Fill these in any semester.'}
          </span>
          {children}
        </div>
      </div>
    </div>
  );
}

/** The ⋯ menu on a suggested space: choose, move later, set aside or remove. */
export function SpaceMenu({ slot, laterSem, onPick }: { slot: Slot; laterSem: { id: string; label: string } | null; onPick: () => void }) {
  const planId = useContext(PlanContext)?.plan.id;
  const [open, setOpen] = useState(false);
  if (!planId) return null;
  const act = (reason: string, fn: (x: Slot, slots: Slot[]) => Slot[] | void) => {
    setOpen(false);
    void savePlan(planId, reason, (d) => {
      const x = d.slots.find((y) => y.id === slot.id);
      if (!x) return;
      const next = fn(x, d.slots);
      if (next) d.slots = next;
    });
  };
  const item = 'flex min-h-10 w-full items-center rounded-lg px-3 text-left text-[13px] hover:bg-canvas sm:min-h-9';
  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger
        aria-label={`Options for ${slot.label}`}
        className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-canvas hover:text-ink"
      >
        <MoreHorizontal className="size-4" aria-hidden />
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="end"
          sideOffset={4}
          collisionPadding={12}
          className="course-actions z-[60] flex w-56 flex-col rounded-xl border border-line bg-surface p-1 shadow-lg data-[state=open]:animate-pop-in"
        >
          <button type="button" className={item} onClick={() => (setOpen(false), onPick())}>
            Choose a course
          </button>
          {laterSem && (
            <button type="button" className={item} onClick={() => act(`Moved ${slot.label} to ${laterSem.label}`, (x) => void (x.sem = laterSem.id))}>
              Move to {laterSem.label}
            </button>
          )}
          <button type="button" className={item} onClick={() => act(`Set aside ${slot.label}`, (x) => void (x.sem = null))}>
            Not this semester
          </button>
          <button type="button" className={cn(item, 'text-bad')} onClick={() => act(`Removed a space for ${slot.label}`, (x, all) => all.filter((y) => y !== x))}>
            Remove
          </button>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

/** An elective or basket space still to be filled. Internship credit is fixed, so it shows as a plain row. */
export function SlotRow({ slot, onPick, internship, gradeDue }: { slot: Slot; onPick: () => void; internship?: Internship; gradeDue?: boolean }) {
  const planId = useContext(PlanContext)?.plan.id;
  const unneeded = useUnneededSlots().has(slot.id);
  if (unneeded && planId)
    return (
      <div className="flex min-h-11 w-full items-center gap-2 rounded-[10px] border-[1.5px] border-dashed border-line-dashed px-2.5 py-2 text-[13px] text-muted">
        <span className="min-w-0 flex-1 line-through">{slot.label}</span>
        <Badge>Not needed</Badge>
        <Button
          size="sm"
          variant="ghost"
          onClick={(e) => {
            e.stopPropagation();
            void savePlan(planId, `Removed a space for ${slot.label}`, (d) => {
              d.slots = d.slots.filter((x) => x.id !== slot.id);
            });
          }}
        >
          Remove
        </Button>
      </div>
    );
  if (slot.kind === 'internship') {
    const label = internship?.code || slot.label;
    return (
      <div className="flex min-h-11 w-full items-center gap-2 rounded-[10px] border border-line bg-surface px-2.5 py-2 text-[13px]">
        <span className="min-w-0 flex-1 font-medium">
          {slot.label}
          {internship?.code && <span className="font-normal text-muted"> {internship.code}</span>}
        </span>
        <Badge>Internship</Badge>
        <span className="shrink-0 text-muted">{slot.units}u</span>
        {gradeDue && internship?.code && planId && (
          <GradePicker
            code={label}
            value={internship.grade}
            options={INTERNSHIP_RESULTS}
            onPick={(g) =>
              void savePlan(planId, `Recorded result for ${label}`, (d) => {
                const x = d.internships.find((y) => y.id === internship.id);
                if (x) x.grade = g;
              })
            }
          />
        )}
      </div>
    );
  }
  const { suggest, sem } = slot;
  if (suggest && planId && sem)
    return (
      <div className="flex min-h-11 w-full items-center gap-2 rounded-[10px] border-[1.5px] border-dashed border-line-dashed px-2.5 py-1.5 text-[13px] text-muted hover:border-accent">
        <button type="button" onClick={onPick} className="flex min-h-9 min-w-0 flex-1 flex-col text-left hover:text-accent">
          <span>{slot.label}</span>
          <span className="text-xs">Suggested: {suggest.code}</span>
        </button>
        <Button
          size="sm"
          variant="soft"
          className="shrink-0"
          aria-label={`Add ${suggest.code} for ${slot.label}`}
          onClick={(e) => {
            e.stopPropagation();
            void savePlan(planId, `Added ${suggest.code} for ${slot.label}`, (d) => {
              d.modules.push(
                newModule({
                  id: newId(),
                  code: suggest.code,
                  title: suggest.title,
                  units: suggest.units,
                  sem,
                  category: slot.category,
                  programmes: slot.programme ? [slot.programme] : [],
                }),
              );
              d.slots = d.slots.filter((x) => x.id !== slot.id);
            });
          }}
        >
          <Plus aria-hidden /> Add {suggest.code}
        </Button>
      </div>
    );
  return (
    <button
      type="button"
      onClick={onPick}
      className="flex min-h-11 w-full items-center gap-2 rounded-[10px] border-[1.5px] border-dashed border-line-dashed px-2.5 py-2 text-left text-[13px] text-muted hover:border-accent hover:text-accent"
    >
      <Plus className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">
        {slot.label}
        {slot.kind === 'exchange' && ' (exchange)'}
      </span>
      {spaceFor(slot) && <Badge>{spaceFor(slot)}</Badge>}
      <span className="shrink-0">{slot.units}u</span>
    </button>
  );
}
