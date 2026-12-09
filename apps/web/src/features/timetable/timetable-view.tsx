import type { Plan, Semester } from '@plannerpromax/domain';
import {
  abbreviate,
  findClashes,
  lessonGroups,
  minutes,
  parseShareUrl,
  resolveSharedChoice,
  shareUrl,
  solveChoices,
  type ClassChoice,
  type Lesson,
  type ModuleDetail,
  type PlacedLesson,
} from '@plannerpromax/nusmods';
import { newModule } from '@plannerpromax/domain';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { AlertCircle, Link2, Plus, Share2, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/field';
import { ChipGroup } from '@/components/ui/pickers';
import { getModule } from '@/lib/nusmods';
import { plans } from '@/lib/plans';
import { cn, newId } from '@/lib/utils';

const COLOURS = ['#f97316', '#3b82f6', '#10b981', '#a855f7', '#ef4444', '#0ea5e9', '#ca8a04', '#ec4899', '#14b8a6', '#6366f1', '#65a30d', '#f43f5e'];
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Today if it is a weekday, else Monday (weekends look ahead to the coming week). */
const todayName = () => DAYS[(new Date().getDay() + 6) % 7 < 5 ? (new Date().getDay() + 6) % 7 : 0]!;
const isPhone = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 639px)').matches;
const HOUR = 52;

/** NUSMods semester number for a plan semester; special terms use NUSMods' 3 and 4. */
const nusmodsSem = (s: Semester) => (s.type === 3 ? 3 : s.type);

type Loaded = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; detail: ModuleDetail; lessons: Lesson[] };

/** A weekly timetable for one semester of the plan, laid out like NUSMods, with class switching and clash checks. */
export function TimetableView({ plan, semesters, onAddCourse }: { plan: Plan; semesters: Semester[]; onAddCourse?: (sem: string) => void }) {
  const choosable = semesters.filter((s) => !plan.exchangeSems.includes(s.id) && (s.type !== 3 || plan.modules.some((m) => m.sem === s.id)));
  const now = semesters.find((s) => s.id === plan.currentSem);
  const [semId, setSemId] = useState(() => choosable.find((s) => s.index >= (now?.index ?? 0))?.id ?? choosable[0]?.id ?? plan.currentSem);
  const sem = semesters.find((s) => s.id === semId)!;
  // On phones the semester chips scroll sideways: bring the selected one into view.
  const chipRow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    chipRow.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [semId]);
  const startYear = Number(sem.nusmodsYear.slice(0, 4));
  const codes = useMemo(() => plan.modules.filter((m) => m.sem === semId && !m.exchange).map((m) => m.code), [plan.modules, semId]);
  const [loaded, setLoaded] = useState<Record<string, Loaded>>({});
  const [picking, setPicking] = useState<{ code: string; type: string } | null>(null);
  const [message, setMessage] = useState('');
  const [importText, setImportText] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  // On phones the week is too wide: start on one day and let the student switch to the full week.
  const [oneDay, setOneDay] = useState(isPhone);
  const [day, setDay] = useState(todayName);

  useEffect(() => {
    let cancelled = false;
    setLoaded(Object.fromEntries(codes.map((c) => [c, { status: 'loading' } as Loaded])));
    for (const code of codes) {
      getModule(startYear, code)
        .then(({ value }) => {
          const lessons = value.semesterData.find((d) => d.semester === nusmodsSem(sem) || (sem.type === 3 && d.semester === 4))?.timetable ?? [];
          if (!cancelled) setLoaded((p) => ({ ...p, [code]: { status: 'ready', detail: value, lessons } }));
        })
        .catch((e: Error) => !cancelled && setLoaded((p) => ({ ...p, [code]: { status: 'error', message: e.message } })));
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codes.join(','), startYear, semId]);

  const saved = plan.timetable[semId]?.modules ?? {};
  const ready = codes.flatMap((code) => {
    const l = loaded[code];
    return l?.status === 'ready' && l.lessons.length > 0 ? [{ code, lessons: l.lessons }] : [];
  });
  // Classes the student has not picked are chosen so that nothing clashes, when that is possible.
  const choices = useMemo(() => solveChoices(ready, saved), [loaded, saved, codes.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const placed: (PlacedLesson & { colour: string; selected: boolean; options: number })[] = [];
  codes.forEach((code, i) => {
    const l = loaded[code];
    if (l?.status !== 'ready' || l.lessons.length === 0) return;
    const choice = choices[code]!;
    const groups = lessonGroups(l.lessons);
    for (const [type, classes] of Object.entries(groups)) {
      const options = Object.keys(classes).length;
      for (const [cls, ls] of Object.entries(classes)) {
        const selected = choice[type] === cls;
        const showGhost = picking?.code === code && picking.type === type;
        if (!selected && !showGhost) continue;
        for (const lesson of ls) placed.push({ ...lesson, code, colour: COLOURS[i % COLOURS.length]!, selected, options });
      }
    }
  });
  const chosen = placed.filter((p) => p.selected);
  const clashes = findClashes(chosen);
  const clashing = new Set(clashes.flat());
  const clashPairs = [...new Set(clashes.map(([a, b]) => `${a.code} ${abbreviate(a.lessonType)} and ${b.code} ${abbreviate(b.lessonType)}`))];

  const exams = codes
    .map((code) => {
      const l = loaded[code];
      const d = l?.status === 'ready' ? l.detail.semesterData.find((x) => x.semester === nusmodsSem(sem)) : undefined;
      return d?.examDate ? { code, date: d.examDate, duration: d.examDuration ?? 120 } : null;
    })
    .filter((x): x is { code: string; date: string; duration: number } => x !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
  const examClash = (e: (typeof exams)[number]) =>
    exams.some(
      (o) =>
        o !== e && new Date(o.date).getTime() < new Date(e.date).getTime() + e.duration * 60_000 && new Date(e.date).getTime() < new Date(o.date).getTime() + o.duration * 60_000,
    );

  const days = oneDay ? [day] : DAYS.filter((d, i) => i < 5 || placed.some((p) => p.day === d));
  const start = Math.min(8 * 60, ...placed.map((p) => minutes(p.startTime)));
  const end = Math.max(18 * 60, ...placed.map((p) => minutes(p.endTime)));
  const firstHour = Math.floor(start / 60);
  const hours = Array.from({ length: Math.ceil(end / 60) - firstHour }, (_, i) => firstHour + i);

  async function choose(code: string, type: string, cls: string) {
    await plans.update(plan.id, `Changed ${code} ${type.toLowerCase()} to ${cls}`, (draft) => {
      const entry = (draft.timetable[semId] ??= { modules: {} });
      entry.modules[code] = { ...saved[code], [type]: cls };
    });
    setPicking(null);
  }

  async function importLink() {
    const parsed = parseShareUrl(importText);
    if (!parsed) return setMessage('Not a NUSMods share link.');
    const added: string[] = [];
    const problems: string[] = [];
    const resolved: Record<string, ClassChoice> = {};
    for (const [code, shared] of Object.entries(parsed.modules)) {
      try {
        const { value } = await getModule(startYear, code);
        const lessons = value.semesterData.find((d) => d.semester === nusmodsSem(sem))?.timetable ?? [];
        if (!lessons.length) {
          problems.push(`${code} has no classes in ${sem.label}`);
          continue;
        }
        resolved[code] = resolveSharedChoice(lessons, shared);
        if (!plan.modules.some((m) => m.code === code)) added.push(code);
        else if (!codes.includes(code)) problems.push(`${code} is already planned in another semester, so its classes were not changed`);
      } catch (e) {
        problems.push(`${code}: ${(e as Error).message}`);
      }
    }
    await plans.update(plan.id, 'Imported a NUSMods timetable', (draft) => {
      const entry = (draft.timetable[semId] ??= { modules: {} });
      for (const [code, choice] of Object.entries(resolved)) {
        const existing = draft.modules.find((m) => m.code === code);
        if (existing && existing.sem !== semId) continue;
        if (!existing) draft.modules.push(newModule({ id: newId(), code, sem: semId, title: '', units: 4 }));
        entry.modules[code] = choice;
      }
    });
    setImportText('');
    setMessage(
      [
        `Imported ${Object.keys(resolved).length} course(s).`,
        added.length ? `Added to your plan: ${added.join(', ')}. Open them to check units and what they count as.` : '',
        parsed.semester !== nusmodsSem(sem) ? `The link was for Semester ${parsed.semester}; it was applied to ${sem.label}.` : '',
        ...problems,
      ]
        .filter(Boolean)
        .join(' '),
    );
  }

  async function copyLink() {
    const url = shareUrl(nusmodsSem(sem), choices);
    try {
      await navigator.clipboard.writeText(url);
      setMessage('Link copied.');
    } catch {
      setMessage(url);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-2 p-3 sm:p-4">
        <div ref={chipRow} className="flex items-center gap-2">
          <ChipGroup
            label="Timetable semester"
            size="sm"
            className="-mx-3 min-w-0 flex-1 flex-nowrap overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 [&>button]:shrink-0 [&>button]:whitespace-nowrap"
            options={choosable.map((s) => ({ value: s.id, label: s.label, hint: s.academicLabel }))}
            value={semId}
            onChange={(id) => {
              setSemId(id);
              setPicking(null);
            }}
          />
          <PopoverPrimitive.Root open={shareOpen} onOpenChange={setShareOpen}>
            <PopoverPrimitive.Trigger asChild>
              <Button className="shrink-0">
                <Share2 aria-hidden /> <span className="sr-only sm:not-sr-only">Share / import</span>
              </Button>
            </PopoverPrimitive.Trigger>
            <PopoverPrimitive.Portal>
              <PopoverPrimitive.Content
                align="end"
                sideOffset={6}
                collisionPadding={12}
                className="z-[60] flex w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-3 rounded-xl border border-line bg-surface p-3 shadow-lg"
              >
                <Button onClick={() => void copyLink()} disabled={Object.keys(choices).length === 0}>
                  <Link2 aria-hidden /> Copy NUSMods link
                </Button>
                <form
                  className="flex flex-col gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void importLink();
                  }}
                >
                  <Input value={importText} onChange={(e) => setImportText(e.target.value)} placeholder="Paste a NUSMods link" aria-label="NUSMods share link" />
                  <Button type="submit" disabled={!importText.trim()}>
                    <Upload aria-hidden /> Import
                  </Button>
                </form>
              </PopoverPrimitive.Content>
            </PopoverPrimitive.Portal>
          </PopoverPrimitive.Root>
        </div>
        {codes.length > 0 && (
          <div className="flex items-center justify-between gap-2">
            <p className="m-0 text-[13px] text-muted">Tap a lesson to switch classes.</p>
            <button type="button" onClick={() => setOneDay((v) => !v)} className="min-h-9 shrink-0 rounded-lg px-2 text-[13px] font-medium text-accent sm:hidden">
              {oneDay ? 'Show full week' : 'Show one day'}
            </button>
          </div>
        )}
        {codes.length > 0 && oneDay && (
          <ChipGroup
            label="Day"
            size="sm"
            className="sm:hidden"
            options={DAYS.slice(0, 5).map((d) => ({ value: d, label: d.slice(0, 3), hint: d }))}
            value={day}
            onChange={setDay}
          />
        )}
        <p role="status" aria-live="polite" className="m-0 text-[13px] text-muted empty:hidden">
          {message}
        </p>
      </Card>

      {clashes.length > 0 && (
        <div role="alert" className="flex items-start gap-2 rounded-xl bg-bad-soft px-4 py-3 text-[13px] text-bad">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <ul className="m-0 flex flex-col gap-0.5 p-0 [list-style:none]">
            {clashPairs.map((pair) => (
              <li key={pair}>No clash-free option for {pair}.</li>
            ))}
          </ul>
        </div>
      )}

      {codes.length === 0 ? (
        <Card className="flex flex-col items-start gap-3 p-4">
          <div>
            <h2 className="m-0 text-sm font-semibold">No courses in {sem.label} yet</h2>
            <p className="m-0 mt-1 text-[13px] text-muted">Import your NUSMods timetable or add a course to see your week.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setShareOpen(true)}>
              <Upload aria-hidden /> Import from NUSMods
            </Button>
            {onAddCourse && (
              <Button variant="primary" onClick={() => onAddCourse(semId)}>
                <Plus aria-hidden /> Add course
              </Button>
            )}
          </div>
        </Card>
      ) : (
        <>
          <Card className="overflow-x-auto p-2 sm:p-3">
            <div className="grid min-w-[340px]" style={{ gridTemplateColumns: `36px repeat(${days.length}, minmax(0, 1fr))` }}>
              <div />
              {days.map((d) => (
                <div key={d} className="pb-1.5 text-center text-xs font-semibold text-muted">
                  <span className="sm:hidden">{d.slice(0, 3)}</span>
                  <span className="hidden sm:inline">{d}</span>
                </div>
              ))}
              <div className="relative" style={{ height: hours.length * HOUR }}>
                {hours.map((h, i) => (
                  <span key={h} className="absolute right-1.5 -translate-y-1/2 text-[10px] text-muted" style={{ top: i * HOUR }}>
                    {String(h).padStart(2, '0')}
                  </span>
                ))}
              </div>
              {days.map((day) => {
                const items = placed.filter((p) => p.day === day).sort((a, b) => minutes(a.startTime) - minutes(b.startTime));
                // Overlapping lessons share the column side by side.
                const lanes: number[] = [];
                const laneOf = items.map((p) => {
                  let lane = lanes.findIndex((endAt) => endAt <= minutes(p.startTime));
                  if (lane < 0) lane = lanes.push(0) - 1;
                  lanes[lane] = minutes(p.endTime);
                  return lane;
                });
                const width = 100 / Math.max(1, lanes.length);
                return (
                  <div key={day} className="relative border-l border-line" style={{ height: hours.length * HOUR }}>
                    {hours.map((h, i) => (
                      <div key={h} className="absolute inset-x-0 border-t border-line/70" style={{ top: i * HOUR }} />
                    ))}
                    {items.map((p, i) => {
                      const top = ((minutes(p.startTime) - firstHour * 60) / 60) * HOUR;
                      const height = ((minutes(p.endTime) - minutes(p.startTime)) / 60) * HOUR;
                      const isClash = p.selected && clashing.has(p);
                      return (
                        <button
                          key={`${p.code}-${p.lessonType}-${p.classNo}-${i}`}
                          type="button"
                          onClick={() =>
                            p.selected
                              ? setPicking(picking?.code === p.code && picking.type === p.lessonType ? null : p.options > 1 ? { code: p.code, type: p.lessonType } : null)
                              : void choose(p.code, p.lessonType, p.classNo)
                          }
                          aria-label={`${p.code} ${p.lessonType} class ${p.classNo}, ${p.day} ${p.startTime} to ${p.endTime}${p.venue ? `, ${p.venue}` : ''}${p.selected ? '' : '. Choose this class'}${isClash ? '. Clashes' : ''}`}
                          className={cn(
                            'absolute overflow-hidden rounded-md px-1 py-0.5 text-left text-[10px] leading-tight sm:text-[11px]',
                            p.selected ? 'text-white' : 'border-2 border-dashed bg-surface/90',
                            isClash && 'ring-2 ring-bad ring-offset-1',
                            picking && p.selected && !(picking.code === p.code && picking.type === p.lessonType) && 'opacity-40',
                          )}
                          style={{
                            top: top + 1,
                            height: height - 2,
                            left: `calc(${laneOf[i]! * width}% + 2px)`,
                            width: `calc(${width}% - 4px)`,
                            background: p.selected ? p.colour : undefined,
                            borderColor: p.selected ? undefined : p.colour,
                            color: p.selected ? undefined : p.colour,
                          }}
                        >
                          <b className="block">{p.code}</b>
                          {abbreviate(p.lessonType)} [{p.classNo}]<span className="hidden sm:block">{p.venue}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            <Card className="flex flex-col gap-2 p-3 sm:p-4">
              <h2 className="m-0 text-sm font-semibold">Courses this semester</h2>
              <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px]">
                {codes.map((code, i) => {
                  const l = loaded[code];
                  return (
                    <li key={code} className="flex items-center gap-2">
                      <span aria-hidden className="size-3 shrink-0 rounded-sm" style={{ background: COLOURS[i % COLOURS.length] }} />
                      <b>{code}</b>
                      <span className="min-w-0 flex-1 truncate text-muted">
                        {l?.status === 'loading' && 'Loading classes...'}
                        {l?.status === 'error' && l.message}
                        {l?.status === 'ready' && (l.lessons.length ? l.detail.title : `No classes listed for ${sem.label}`)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Card>
            <Card className="flex flex-col gap-2 p-3 sm:p-4">
              <h2 className="m-0 text-sm font-semibold">Exams</h2>
              <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px]">
                {exams.map((e) => (
                  <li key={e.code} className={cn('flex justify-between gap-2', examClash(e) && 'font-semibold text-bad')}>
                    <span>
                      {e.code}
                      {examClash(e) && ' · clash'}
                    </span>
                    <span className={examClash(e) ? '' : 'text-muted'}>
                      {new Date(e.date).toLocaleString('en-SG', {
                        timeZone: 'Asia/Singapore',
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </span>
                  </li>
                ))}
                {exams.length === 0 && <li className="text-muted">No exam dates listed for these courses.</li>}
              </ul>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
