import { categoryInElectiveSpace } from '@plannerpromax/curriculum';
import { isFailed, type Plan, type Semester } from '@plannerpromax/domain';
import {
  abbreviate,
  clashingClasses,
  findClashes,
  lessonGroups,
  parseShareUrl,
  resolveSharedChoice,
  resolveTaught,
  shareUrl,
  type ClassChoice,
  type TaughtClasses,
} from '@plannerpromax/nusmods';
import { activeInSemester, fillOpenSpace, newModule } from '@plannerpromax/domain';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import {
  AlertCircle,
  CalendarCheck,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Eye,
  EyeOff,
  FileText,
  Image,
  Link2,
  Navigation,
  Plus,
  Rows3,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CourseLink } from '@/components/course-link';
import { note, savePlan, toast } from '@/components/toaster';
import { Input } from '@/components/ui/field';
import { ChipGroup } from '@/components/ui/pickers';
import { isHover } from '@/lib/hover';
import { saveIcs, toIcs } from '@/lib/ics';
import { getModule } from '@/lib/nusmods';
import { useCurriculum } from '@/lib/curriculum';
import { examOf, nusmodsSem, termData, useSemesterLessons } from './use-semester-lessons';
import { plans } from '@/lib/plans';
import { cn, newId } from '@/lib/utils';
import { DAYS, hourRange, readLayout, readView, saveLayout, saveView, type Layout, type View } from './layout';
import { useTimetableColours } from './palettes';
import { timetableEvents } from './timetable-calendar';
import { saveTimetable, type ExportKind, type Paper } from './timetable-export';
import { hasRoom, HorizontalGrid, VerticalGrid, type GridLesson } from './timetable-grid';
import { useWhack } from '../whack/use-whack';
import { openVenue } from '../venues/venue-store';
import { sgt } from '../overview/next-class';
import { semesterCalendar } from '@/lib/academic-calendar';
import { useExtras } from '@/lib/extras';
import { useNow, usePhone } from '@/lib/hooks';
import { FullWeek, PhoneWeek } from './phone-week';
import { WeekNav, type WeekSteps } from './week-nav';
import { buildWeek, currentMonday, examBlock, lessonsIn, weekBounds } from './weeks';

/** A weekly timetable for one semester of the plan, laid out like NUSMods, with class switching and clash checks. */
export function TimetableView({
  plan,
  semesters,
  openSem,
  onAddCourse,
}: {
  plan: Plan;
  semesters: Semester[];
  /** Semester a link asked for. */
  openSem?: string;
  onAddCourse?: (sem: string) => void;
}) {
  const choosable = semesters.filter((s) => !plan.exchangeSems.includes(s.id) && (s.type !== 3 || plan.modules.some((m) => activeInSemester(m, s.id))));
  if (!choosable.length) return <Card className="p-4">No NUS semesters available. All of yours are on exchange.</Card>;
  return <SemesterTimetable key={plan.id} plan={plan} semesters={semesters} choosable={choosable} openSem={openSem} onAddCourse={onAddCourse} />;
}

function SemesterTimetable({
  plan,
  semesters,
  choosable,
  openSem,
  onAddCourse,
}: {
  plan: Plan;
  semesters: Semester[];
  choosable: Semester[];
  openSem?: string;
  onAddCourse?: (sem: string) => void;
}) {
  const curriculum = useCurriculum();
  const COLOURS = useTimetableColours();
  const current = semesters.find((s) => s.id === plan.currentSem);
  const fallback = choosable.find((s) => s.index >= (current?.index ?? 0)) ?? choosable[0]!;
  const [selectedSem, setSemId] = useState(fallback.id);
  // A shorter plan or a newly selected exchange semester can invalidate the old choice.
  const sem = choosable.find((s) => s.id === selectedSem) ?? fallback;
  const semId = sem.id;
  const { codes, taught, hidden, loaded, choices, startYear } = useSemesterLessons(plan, sem);
  const all = [...codes, ...taught];
  const loadingClasses = all.some((code) => !loaded[code] || loaded[code]?.status === 'loading');
  const taughtOf = (code: string): TaughtClasses => (taught.includes(code) ? (plan.timetable[semId]?.ta?.[code] ?? {}) : {});
  // `venue` is the room of the lesson tapped, for directions.
  const [picking, setPicking] = useState<{ code: string; type: string; venue?: string } | null>(null);
  const pickSem = (id: string) => {
    setSemId(id);
    setMonday(null);
    setDay(null);
    setPicking(null);
  };
  useEffect(() => {
    if (openSem) pickSem(openSem);
  }, [openSem]);
  const [settled, setSettled] = useState<{ code: string; type: string; classNo: string } | null>(null);
  const [importText, setImportText] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  // A saved timetable looks like the app does now, unless the student picks the other.
  const [pickedPaper, setPickedPaper] = useState<Paper | null>(null);
  const paper = pickedPaper ?? (document.documentElement.classList.contains('dark') ? 'dark' : 'light');
  const gridTop = useRef<HTMLDivElement>(null);
  // Semesters stay on one line and scroll sideways if they must; the one shown is kept in view.
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const chip = top.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]');
    const row = chip?.parentElement;
    if (!chip || !row) return;
    const a = chip.getBoundingClientRect();
    const b = row.getBoundingClientRect();
    if (a.left < b.left || a.right > b.right) row.scrollLeft += a.left - b.left - 40;
  }, [semId]);
  const phone = usePhone();
  // If they turned it on, phones show one day at a time, and the whole week on a page of its own.
  const [{ compactPhone }] = useExtras();
  const compact = phone && compactPhone;
  const [full, setFull] = useState(false);
  const [fullShare, setFullShare] = useState(false);
  // The week and the phone's day, once the student has chosen one; until then they follow the calendar.
  const [monday, setMonday] = useState<number | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [view, setView] = useState<View>(readView);
  const now = useNow();
  const [layout, setLayout] = useState<Layout>(readLayout);
  const horizontal = layout === 'horizontal';
  const pickLayout = (l: Layout) => {
    setLayout(l);
    saveLayout(l);
  };
  const pickView = (v: View) => {
    setView(v);
    saveView(v);
    setPicking(null);
    setMonday(null);
    setDay(null);
  };

  const placed: GridLesson[] = [];
  all.forEach((code, i) => {
    const l = loaded[code];
    if (l?.status !== 'ready' || l.lessons.length === 0 || hidden.has(code)) return;
    const ta = taught.includes(code);
    const choice = choices[code] ?? {};
    const teaching = taughtOf(code);
    const groups = lessonGroups(l.lessons);
    for (const [type, classes] of Object.entries(groups)) {
      const options = Object.keys(classes).length;
      for (const [cls, ls] of Object.entries(classes)) {
        const selected = ta ? Boolean(teaching[type]?.includes(cls)) : choice[type] === cls;
        const showGhost = picking?.code === code && picking.type === type;
        if (!selected && !showGhost) continue;
        for (const lesson of ls) placed.push({ ...lesson, code, colour: COLOURS[i % COLOURS.length]!, selected, options, ta });
      }
    }
  });
  const pickingInfo = picking ? placed.find((p) => p.code === picking.code && p.lessonType === picking.type) : undefined;
  const chosen = placed.filter((p) => p.selected);
  const clashes = findClashes(chosen);
  const clashing = new Set(clashes.flat());
  // While switching, the other classes that would clash with the rest of the week.
  const ghostClash = picking
    ? clashingClasses(
        picking.code,
        picking.type,
        placed.filter((p) => !p.selected),
        chosen,
      )
    : new Set<string>();
  const clashNotes = [
    ...new Set(
      clashes.map(([a, b]) => {
        // Taught classes are picked by hand, so there may well be another option.
        if (taught.includes(a.code) || taught.includes(b.code))
          return `${a.code} ${abbreviate(a.lessonType)} ${a.classNo} and ${b.code} ${abbreviate(b.lessonType)} ${b.classNo} clash.`;
        return `No clash-free option for ${a.code} ${abbreviate(a.lessonType)} and ${b.code} ${abbreviate(b.lessonType)}.`;
      }),
    ),
  ];

  const exams = codes
    .map((code) => {
      const e = examOf(loaded[code], sem);
      return e ? { code, ...e } : null;
    })
    .filter((x): x is { code: string; date: string; duration: number } => x !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
  const examClash = (e: (typeof exams)[number]) =>
    exams.some(
      (o) =>
        o !== e && new Date(o.date).getTime() < new Date(e.date).getTime() + e.duration * 60_000 && new Date(e.date).getTime() < new Date(o.date).getTime() + o.duration * 60_000,
    );

  const noExam = codes.filter((c) => loaded[c]?.status === 'ready' && !exams.some((e) => e.code === c));
  const colourOf = (code: string) => COLOURS[all.indexOf(code) % COLOURS.length]!;

  // The course pointed at in the lists. A row only clears its own, so moving to the next row doesn't blink.
  const [lit, setLit] = useState<string | null>(null);
  const onLit = (code: string, on: boolean) => setLit((l) => (on ? code : l === code ? null : l));

  // A real week of the semester, when NUS has published its dates. Without them, one plain week stands for all.
  const cal = semesterCalendar(sem);
  const examBlocks = exams.map((e) => examBlock({ ...e, colour: colourOf(e.code), clash: examClash(e) }));
  const { dayIndex, dayNumber: todayNumber, minutes: minute } = sgt(now);
  const thisMonday = cal ? currentMonday(cal, now, chosen.some((p) => p.day === 'Saturday') || examBlocks.some((e) => e.date === todayNumber)) : null;
  const [firstMonday, lastMonday] = cal ? weekBounds(cal) : [0, 0];
  const shownMonday = monday ?? thisMonday ?? firstMonday;
  const calendarWeek = cal ? buildWeek(sem, shownMonday, examBlocks, loadingClasses) : null;
  // The normal view has no dates; it only marks today.
  const week = view === 'weekly' ? calendarWeek : null;
  const goTo = (m: number | null) => () => {
    setMonday(m);
    setDay(null);
  };
  const steps: WeekSteps | null = week && {
    week,
    onPrevious: shownMonday > firstMonday ? goTo(shownMonday - 7) : undefined,
    onNext: shownMonday < lastMonday ? goTo(shownMonday + 7) : undefined,
    onThisWeek: thisMonday !== null && shownMonday !== thisMonday ? goTo(null) : undefined,
  };
  // A class is switched for the whole semester, so every day opens up while choosing, even in recess or exam weeks.
  const dated = week && !picking ? week : null;
  const { shown, away } = dated ? lessonsIn(placed, sem, dated) : { shown: placed, away: [] as GridLesson[] };
  const weekExams = dated?.exams ?? [];
  const days = DAYS.filter((d, i) => i < 5 || placed.some((p) => p.day === d) || weekExams.some((e) => e.day === d));
  const today = calendarWeek && todayNumber >= shownMonday && todayNumber <= shownMonday + 5 ? (DAYS[dayIndex] ?? null) : null;
  const busy = (d: string) => weekExams.some((e) => e.day === d) || shown.some((p) => p.day === d && p.selected);
  const shownDay = (day && days.includes(day) ? day : today && days.includes(today) ? today : days.find(busy)) ?? DAYS[0]!;
  const { firstHour, hours } = hourRange([...placed, ...weekExams]);
  const nowInTerm = today && !calendarWeek!.off[today] && !calendarWeek!.exams.some((e) => e.day === today) ? { day: today, minute } : null;

  const whack = useWhack({
    plan,
    semesters,
    sem,
    codes,
    chosen: [...shown.filter((p) => p.selected), ...weekExams],
    exams,
    days,
    hours,
    layout,
    colourOf: (code) => (all.includes(code) ? colourOf(code) : undefined),
    fallbackColours: COLOURS,
    onStart: () => setPicking(null),
  });

  async function choose(code: string, type: string, cls: string) {
    await plans.update(plan.id, `Changed ${code} ${type.toLowerCase()} to ${cls}`, (draft) => {
      const entry = (draft.timetable[semId] ??= { modules: {} });
      entry.modules[code] = { ...entry.modules[code], [type]: cls };
    });
    setSettled({ code, type, classNo: cls });
    setPicking(null);
  }

  type Entry = Plan['timetable'][string];
  /** Changes this semester's timetable entry. */
  const change = (reason: string, edit: (entry: Entry, draft: Plan) => void) => savePlan(plan.id, reason, (draft) => edit((draft.timetable[semId] ??= { modules: {} }), draft));

  function addCourse(draft: Plan, code: string, title: string, units: number) {
    const m = newModule({
      id: newId(),
      code,
      sem: semId,
      title,
      units,
      category: categoryInElectiveSpace(curriculum.status === 'ready' ? curriculum.data : null, draft, code),
    });
    draft.modules.push(m);
    fillOpenSpace(draft, m, semesters);
  }

  function toggleHidden(code: string) {
    setPicking(null);
    void change(`${hidden.has(code) ? 'Showed' : 'Hid'} ${code} on the timetable`, (entry) => {
      const rest = (entry.hidden ?? []).filter((c) => c !== code);
      entry.hidden = hidden.has(code) ? rest : [...rest, code];
    });
  }

  /** Adds or removes one class of a taught course. */
  const toggleTaught = (code: string, type: string, cls: string) =>
    change(`Changed the ${code} classes you teach`, (entry) => {
      const course = entry.ta?.[code];
      if (!course) return;
      const now = course[type] ?? [];
      course[type] = now.includes(cls) ? now.filter((c) => c !== cls) : [...now, cls];
    });

  /** From taking a course to teaching it: it leaves the plan, and keeps its classes other than lectures. */
  async function teach(code: string) {
    setPicking(null);
    const saved = await change(`Switched ${code} to teaching`, (entry, draft) => {
      const m = draft.modules.find((x) => x.code === code && activeInSemester(x, semId));
      if (m) entry.taken = { ...entry.taken, [code]: m };
      draft.modules = draft.modules.filter((x) => x !== m);
      const classes = Object.entries(choices[code] ?? {}).filter(([type]) => type !== 'Lecture');
      entry.ta = { ...entry.ta, [code]: Object.fromEntries(classes.map(([type, cls]) => [type, [cls]])) };
    });
    if (saved) toast(`You’re teaching ${code}. It no longer counts in your plan.`);
  }

  /** From teaching a course to taking it: back in the plan just as it was, or added like any other course. */
  async function take(code: string) {
    setPicking(null);
    const l = loaded[code];
    const saved = await change(`Switched ${code} to taking`, (entry, draft) => {
      const before = entry.taken?.[code];
      if (before) draft.modules.push(before);
      else if (l?.status === 'ready') addCourse(draft, code, l.detail.title, l.detail.moduleCredit);
      else return;
      delete entry.ta?.[code];
      delete entry.taken?.[code];
    });
    if (saved) toast(`You’re taking ${code}. It counts in your plan.`);
  }

  /** A course being taken leaves the plan too, as Remove does there. */
  async function remove(code: string) {
    setPicking(null);
    const from = taught.includes(code) ? 'timetable' : 'plan';
    const saved = await change(`Removed ${code}`, (entry, draft) => {
      if (from === 'plan') draft.modules = draft.modules.filter((m) => !(m.code === code && !m.exchange && activeInSemester(m, semId)));
      delete entry.ta?.[code];
      delete entry.taken?.[code];
      delete entry.modules[code];
      entry.hidden = entry.hidden?.filter((c) => c !== code);
    });
    if (saved) toast(`Removed ${code} from your ${from}.`);
  }

  // The settle animation and the focus run once, as the swapped block mounts.
  useEffect(() => {
    if (!settled) return;
    const t = setTimeout(() => setSettled(null), 700);
    return () => clearTimeout(t);
  }, [settled]);

  useEffect(() => {
    if (!picking) return;
    // Escape closes an open map first.
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && setPicking(null);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [picking]);

  async function importLink() {
    const parsed = parseShareUrl(importText);
    if (!parsed) return note('Not a NUSMods share link.');
    const added: string[] = [];
    const problems: string[] = [];
    const resolved: Record<string, { choice: ClassChoice; title: string; units: number }> = {};
    for (const [code, shared] of Object.entries(parsed.modules)) {
      try {
        const { value } = await getModule(startYear, code);
        const lessons = termData(value, sem)?.timetable ?? [];
        if (!lessons.length) {
          problems.push(`${code} has no classes in ${sem.label}`);
          continue;
        }
        if (plan.modules.some((m) => m.code === code && !isFailed(m)) && !codes.includes(code)) {
          problems.push(`${code} is already planned in another semester, so its classes were not changed`);
          continue;
        }
        resolved[code] = { choice: resolveSharedChoice(lessons, shared), title: value.title, units: value.moduleCredit };
      } catch (e) {
        problems.push(`${code}: ${(e as Error).message}`);
      }
    }
    const teaching: Record<string, TaughtClasses> = {};
    for (const [code, pairs] of Object.entries(parsed.ta)) {
      if (codes.includes(code)) {
        problems.push(`${code} is in your plan this semester, so it was not added as a course you teach`);
        continue;
      }
      try {
        teaching[code] = resolveTaught(termData((await getModule(startYear, code)).value, sem)?.timetable ?? [], pairs);
      } catch (e) {
        problems.push(`${code}: ${(e as Error).message}`);
      }
    }
    let imported = 0;
    await plans.update(plan.id, 'Imported a NUSMods timetable', (draft) => {
      const entry = (draft.timetable[semId] ??= { modules: {} });
      for (const [code, { choice, title, units }] of Object.entries(resolved)) {
        const existing = draft.modules.find((m) => m.code === code && (!isFailed(m) || m.sem === semId));
        if (existing && (!activeInSemester(existing, semId) || existing.exchange)) continue;
        if (!existing) {
          addCourse(draft, code, title, units);
          added.push(code);
        }
        imported++;
        entry.modules[code] = choice;
      }
      if (Object.keys(teaching).length) entry.ta = { ...entry.ta, ...teaching };
      // Only courses on this timetable can be hidden.
      const here = (code: string) => code in teaching || draft.modules.some((m) => m.code === code && activeInSemester(m, semId) && !m.exchange);
      const hide = parsed.hidden.filter(here);
      if (hide.length) entry.hidden = [...new Set([...(entry.hidden ?? []), ...hide])];
    });
    setImportText('');
    note(
      [
        `Imported ${imported} course(s).`,
        added.length ? `Added to your plan: ${added.join(', ')}.` : '',
        Object.keys(teaching).length ? `Teaching: ${Object.keys(teaching).join(', ')}.` : '',
        parsed.semester !== nusmodsSem(sem) ? `The link was for Semester ${parsed.semester}; it was applied to ${sem.label}.` : '',
        ...problems,
      ]
        .filter(Boolean)
        .join(' '),
    );
  }

  async function copyLink() {
    const url = shareUrl(nusmodsSem(sem), choices, {
      hidden: all.filter((c) => hidden.has(c)),
      ta: Object.fromEntries(
        taught.flatMap((code) => {
          const l = loaded[code];
          return l?.status === 'ready' ? [[code, { lessons: l.lessons, taught: taughtOf(code) }]] : [];
        }),
      ),
    });
    try {
      await navigator.clipboard.writeText(url);
      note('Link copied.');
    } catch {
      note(url);
    }
  }

  /** The normal timetable, even while one week is shown. Exams of hidden courses stay: they still have to be sat. */
  async function save(kind: ExportKind) {
    const missing = all.filter((code) => loaded[code]?.status === 'error');
    try {
      await saveTimetable(
        kind,
        {
          title: `${sem.label} timetable`,
          subtitle: sem.academicLabel,
          layout,
          paper,
          lessons: chosen,
          clashing,
          exams: exams.map((e) => {
            const l = loaded[e.code];
            return { ...e, title: l?.status === 'ready' ? l.detail.title : '', colour: colourOf(e.code), clash: examClash(e) };
          }),
        },
        `${semId}-timetable`,
      );
      note(missing.length ? `Timetable saved without ${missing.join(', ')}, which could not load.` : 'Timetable saved.');
    } catch (e) {
      note((e as Error).message);
    }
  }

  /** The whole semester's lessons and exams, as repeating events for the student's own calendar. */
  function addToCalendar() {
    const { events, undated } = timetableEvents(
      sem,
      chosen,
      exams.map((e) => {
        const l = loaded[e.code];
        return { ...e, title: l?.status === 'ready' ? l.detail.title : '' };
      }),
    );
    const missing = [...new Set([...undated, ...all.filter((code) => loaded[code]?.status === 'error')])];
    if (!events.length) return note('NUS has not published the dates for this semester yet.');
    saveIcs(toIcs(events, `${sem.label} timetable`, new Date()), `${semId}-timetable`);
    note(missing.length ? `Calendar file ready, without lessons for ${missing.join(', ')}.` : 'Calendar file ready. If it didn’t open, look in your downloads.');
  }

  const share = (open: boolean, onOpenChange: (open: boolean) => void) => (
    <PopoverPrimitive.Root open={open} onOpenChange={onOpenChange}>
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
          className="z-[60] flex w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-3 rounded-xl border border-line bg-surface p-3 shadow-lg data-[state=open]:animate-pop-in"
        >
          <div role="group" aria-label="Save timetable" className="flex flex-col gap-1.5 border-b border-line pb-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold">Save timetable</span>
              <ChipGroup
                label="Saved timetable colours"
                size="sm"
                options={[
                  { value: 'light', label: 'Light' },
                  { value: 'dark', label: 'Dark' },
                ]}
                value={paper}
                onChange={setPickedPaper}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['PNG', Image],
                  ['PDF', FileText],
                ] as const
              ).map(([kind, Icon]) => (
                <Button key={kind} onClick={() => void save(kind)} disabled={loadingClasses || (chosen.length === 0 && exams.length === 0)}>
                  <Icon aria-hidden /> {kind}
                </Button>
              ))}
              <Button className="col-span-2" onClick={addToCalendar} disabled={loadingClasses || (chosen.length === 0 && exams.length === 0)}>
                <CalendarPlus aria-hidden /> Add to calendar
              </Button>
            </div>
          </div>
          <Button onClick={() => void copyLink()} disabled={Object.keys(choices).length === 0 && taught.length === 0}>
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
  );
  const layoutPicker = (words: boolean) => (
    <div role="radiogroup" aria-label="Timetable layout" className={cn('flex shrink-0 overflow-hidden border border-line-strong', words ? 'rounded-full' : 'rounded-lg')}>
      {(
        [
          ['vertical', 'Vertical timetable', Columns3],
          ['horizontal', 'Horizontal timetable', Rows3],
        ] as const
      ).map(([value, label, Icon]) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={layout === value}
          aria-label={label}
          title={label}
          onClick={() => pickLayout(value)}
          className={cn(
            'inline-flex items-center justify-center',
            words ? 'h-11 gap-1.5 px-3.5 text-[13px] font-medium' : 'size-9 md:size-8',
            layout === value ? 'bg-accent text-white' : 'bg-surface text-muted hover:text-ink',
          )}
        >
          <Icon className="size-4" aria-hidden />
          {words && label.split(' ')[0]}
        </button>
      ))}
    </div>
  );
  const lessonTap = (p: GridLesson) => {
    const active = picking?.code === p.code && picking.type === p.lessonType;
    if (p.ta && active) void toggleTaught(p.code, p.lessonType, p.classNo);
    else if (!p.selected) void choose(p.code, p.lessonType, p.classNo);
    else setPicking(active ? null : { code: p.code, type: p.lessonType, venue: hasRoom(p) ? p.venue : undefined });
  };
  const directions = (p: GridLesson) => openVenue({ code: p.venue, sem: semId });
  const litCode = !picking && !whack.playing && shown.some((p) => p.code === lit && days.includes(p.day)) ? lit : null;
  const Grid = horizontal ? HorizontalGrid : VerticalGrid;
  const grid = (
    <Grid
      days={days}
      lessons={shown}
      firstHour={firstHour}
      hours={hours}
      clashing={clashing}
      ghostClash={ghostClash}
      picking={picking}
      settled={settled}
      now={nowInTerm}
      dates={week?.dates}
      today={today}
      off={dated?.off}
      exams={weekExams}
      narrow={phone}
      lit={litCode}
      onLesson={lessonTap}
      onDirections={directions}
    />
  );
  const pickingBar = picking && pickingInfo && (
    <>
      <span role="status" aria-live="polite" className="line-clamp-2 min-w-0 flex-1 font-semibold leading-tight">
        {pickingInfo.ta
          ? `Tap every ${pickingInfo.code} ${pickingInfo.lessonType.toLowerCase()} you teach`
          : pickingInfo.options > 1
            ? `${pickingInfo.code} ${pickingInfo.lessonType} · ${pickingInfo.options} options${ghostClash.size > 0 ? ` · ${ghostClash.size} clash` : ''}`
            : `${pickingInfo.code} ${pickingInfo.lessonType} · only class`}
      </span>
      {picking.venue && (
        <Button size="sm" onClick={() => openVenue({ code: picking.venue!, sem: semId })}>
          <Navigation aria-hidden /> Directions
        </Button>
      )}
      <Button size="sm" variant="primary" onClick={() => setPicking(null)}>
        Done
      </Button>
    </>
  );

  const viewPicker = (className: string) =>
    cal && (
      <div role="radiogroup" aria-label="Timetable view" className={cn('flex shrink-0 rounded-full border border-line-strong bg-surface p-0.5 text-[13px]', className)}>
        {(
          [
            ['normal', 'Normal', 'Every class this semester'],
            ['weekly', 'Weekly', 'One week at a time, with dates, holidays and exams'],
          ] as const
        ).map(([value, label, hint]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={view === value}
            aria-label={`${label} view`}
            title={hint}
            onClick={() => pickView(value)}
            className={cn('h-full min-h-7 whitespace-nowrap rounded-full px-2.5 font-medium', view === value ? 'bg-accent text-white' : 'text-muted hover:text-ink')}
          >
            {label}
            <span className="hidden lg:inline"> view</span>
          </button>
        ))}
      </div>
    );
  // Classes that sit this week out, such as tutorials before Week 3. One tap still changes them.
  const notThisWeek = away.length > 0 && !whack.playing && (
    <div className="mt-2 flex flex-wrap items-center gap-1.5 px-2 pb-1 text-xs">
      <span className="text-muted">Not this week</span>
      {away.map((p) => (
        <button
          key={`${p.code} ${p.lessonType} ${p.classNo}`}
          type="button"
          onClick={() => lessonTap(p)}
          aria-label={`${p.code} ${p.lessonType} ${p.classNo}, not this week, see other classes`}
          className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-line px-2.5 hover:border-accent hover:text-accent max-sm:min-h-11"
        >
          <span aria-hidden className="course-dot size-[7px] rounded-full" style={{ '--c': p.colour } as CSSProperties} />
          <b className="font-semibold">{p.code}</b> {abbreviate(p.lessonType)}
        </button>
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-3">
      <div ref={top} className={cn('flex flex-col gap-2', whack.raised, whack.playing && 'rounded-[var(--radius-card)] bg-surface p-3')}>
        {whack.backdrop}
        <div className="flex items-center gap-2 max-[359px]:flex-wrap">
          {/* Phones step through semesters, so the header stays one row; wider screens show them all. */}
          <div className="flex min-w-0 flex-1 items-center gap-1 sm:hidden">
            {(
              [
                [-1, 'Previous semester', ChevronLeft],
                [1, 'Next semester', ChevronRight],
              ] as const
            ).map(([step, label, Icon], i) => {
              const to = choosable[choosable.findIndex((s) => s.id === semId) + step];
              const button = (
                <button
                  key={label}
                  type="button"
                  aria-label={label}
                  disabled={!to}
                  onClick={() => to && pickSem(to.id)}
                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted hover:text-ink disabled:opacity-30"
                >
                  <Icon className="size-4" aria-hidden />
                </button>
              );
              return i === 0 ? (
                <Fragment key={label}>
                  {button}
                  <span aria-live="polite" className="min-w-0 truncate text-center text-sm font-semibold">
                    {sem.label}
                  </span>
                </Fragment>
              ) : (
                button
              );
            })}
          </div>
          <ChipGroup
            label="Timetable semester"
            size="sm"
            className="hidden min-w-0 flex-1 flex-nowrap overflow-x-auto [scrollbar-width:none] sm:flex [&>button]:shrink-0"
            options={choosable.map((s) => ({ value: s.id, label: s.label, hint: s.academicLabel }))}
            value={semId}
            onChange={pickSem}
          />
          {phone && all.length > 0 && viewPicker('h-10 max-[359px]:order-last max-[359px]:w-full max-[359px]:[&>button]:flex-1')}
          {share(shareOpen, setShareOpen)}
        </div>
        {whack.hud}
      </div>

      {clashes.length > 0 && (
        <div role="alert" className="flex items-start gap-2 rounded-xl bg-bad-soft px-4 py-3 text-[13px] text-bad">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <ul className="m-0 flex flex-col gap-0.5 p-0 [list-style:none]">
            {clashNotes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      {all.length === 0 ? (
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
          {compact && (
            <PhoneWeek
              days={days}
              day={shownDay}
              onDay={setDay}
              today={today}
              steps={steps}
              lessons={shown}
              exams={weekExams}
              clashing={clashing}
              lit={litCode}
              loading={loadingClasses}
              onLesson={(p) => {
                // Its other classes can be on any day, so they are chosen on the whole week.
                setPicking({ code: p.code, type: p.lessonType, venue: hasRoom(p) ? p.venue : undefined });
                setFull(true);
              }}
              onDirections={directions}
              onFull={() => setFull(true)}
            />
          )}
          <FullWeek
            open={compact && full}
            onClose={() => {
              setFull(false);
              setPicking(null);
            }}
            onEscape={() => {
              if (picking) setPicking(null);
              return picking !== null;
            }}
            heading={steps ? <WeekNav {...steps} phone /> : <b className="flex-1 pr-11 text-center text-[15px]">{sem.label}</b>}
            tools={
              pickingBar || (
                <>
                  {layoutPicker(true)}
                  <span className="flex gap-2">
                    {steps?.onThisWeek && (
                      <Button className="min-h-11 rounded-full" onClick={steps.onThisWeek}>
                        This week
                      </Button>
                    )}
                    {share(fullShare, setFullShare)}
                  </span>
                </>
              )
            }
          >
            <div data-layout={layout} className="overflow-x-auto" onClick={(e) => picking && !(e.target as HTMLElement).closest('button') && setPicking(null)}>
              <div aria-busy={loadingClasses} className={cn('relative', horizontal && 'w-max min-w-full')}>
                {grid}
              </div>
            </div>
            {notThisWeek}
          </FullWeek>
          {/* Scroll inside the padding: with the padding inside the scroll area, Safari let lessons show beside the pinned day names. */}
          {!compact && (
            <Card className={cn('@container p-2 max-md:-mx-2 max-md:px-1 sm:p-3', whack.playing && 'relative', whack.cardClass)} data-layout={layout}>
              {/* One row for both states, so the grid does not jump when switching starts. */}
              <div
                ref={gridTop}
                className={cn(
                  'mb-1.5 flex min-h-10 scroll-mt-20 flex-wrap items-center justify-between gap-2 rounded-lg px-2 text-[13px]',
                  // On phones the timetable is taller than the screen, so the buttons stay in view.
                  picking && 'z-[25] bg-surface max-md:sticky max-md:top-[calc(env(safe-area-inset-top)+2.75rem)]',
                )}
              >
                {pickingBar || (
                  <>
                    {steps && phone && <WeekNav {...steps} phone className="min-w-max" />}
                    <span className={cn('flex min-w-0 items-center gap-2', !(steps && phone) && 'flex-1')}>
                      {steps?.onThisWeek && (
                        <Button size="sm" className={cn('rounded-full', phone && 'size-9 p-0')} onClick={steps.onThisWeek} aria-label="This week" title="Back to this week">
                          {phone ? <CalendarCheck aria-hidden /> : 'This week'}
                        </Button>
                      )}
                      {whack.chip}
                      <span role="status" aria-live="polite" className="line-clamp-2 min-w-0 leading-tight text-muted empty:hidden">
                        {loadingClasses ? 'Loading classes…' : !steps && 'Tap a lesson for other classes or directions.'}
                      </span>
                    </span>
                    {/* Centred between two equal sides; without the room it takes a line of its own. */}
                    {steps && !phone && <WeekNav {...steps} className="order-last basis-full @min-[850px]:order-none @min-[850px]:basis-auto" />}
                    <span className={cn('flex items-center justify-end gap-2', steps && '@min-[850px]:flex-1')}>
                      {layoutPicker(false)}
                      {!phone && viewPicker('')}
                    </span>
                  </>
                )}
              </div>
              {/* Clicking empty grid space leaves switching mode. */}
              <div className="overflow-x-auto" onClick={(e) => picking && !(e.target as HTMLElement).closest('button') && setPicking(null)}>
                <div aria-busy={loadingClasses} ref={whack.gridRef} tabIndex={-1} className={cn('relative outline-none', horizontal && 'w-max min-w-full')}>
                  {loadingClasses && !placed.length && (
                    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-10">
                      <div className="loading-line w-full" />
                    </div>
                  )}
                  {grid}
                  {whack.layer}
                </div>
              </div>
              {notThisWeek}
              {whack.screen}
            </Card>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <Card className="flex flex-col gap-2 p-3 sm:p-4">
              <h2 className="m-0 text-sm font-semibold">Courses this semester</h2>
              <ul className="m-0 flex list-none flex-col p-0 text-[13px]">
                {all.map((code) => {
                  const l = loaded[code];
                  const ta = taught.includes(code);
                  const off = hidden.has(code);
                  // A graded or year-long course can't also be one the student teaches.
                  const canTeach = !ta && !plan.modules.some((m) => m.code === code && activeInSemester(m, semId) && (m.final || m.split));
                  // Not one passed or planned in another semester, as many TAs' courses are.
                  const canTake = ta && (l?.status === 'ready' || plan.timetable[semId]?.taken?.[code]) && !plan.modules.some((m) => m.code === code && !isFailed(m));
                  const types = ta && !off && l?.status === 'ready' ? Object.keys(lessonGroups(l.lessons)) : [];
                  return (
                    <CourseRow
                      key={code}
                      code={code}
                      colour={colourOf(code)}
                      lit={lit === code}
                      onLit={onLit}
                      bold
                      off={off}
                      actions={
                        <>
                          {canTeach && (
                            <button type="button" className={ROW_BUTTON} onClick={() => void teach(code)} aria-label={`Teach ${code} instead`} title="I’m a TA for this course">
                              TA
                            </button>
                          )}
                          {canTake && (
                            <button type="button" className={ROW_BUTTON} onClick={() => void take(code)} aria-label={`Take ${code} instead`} title="I’m taking this course">
                              Take
                            </button>
                          )}
                          <button
                            type="button"
                            className={ROW_BUTTON}
                            onClick={() => toggleHidden(code)}
                            aria-pressed={off}
                            aria-label={`Hide ${code}`}
                            title={off ? 'Show on the timetable' : 'Hide from the timetable'}
                          >
                            {off ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                          </button>
                          <button
                            type="button"
                            className={ROW_BUTTON}
                            onClick={() => void remove(code)}
                            aria-label={`Remove ${code} from your ${ta ? 'timetable' : 'plan'}`}
                            title={`Remove from your ${ta ? 'timetable' : 'plan'}`}
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </button>
                        </>
                      }
                      below={
                        types.length > 0 && (
                          <ChipGroup
                            label={`${code} classes you teach`}
                            size="sm"
                            className="pb-2 pl-5"
                            options={types.map((t) => ({ value: t, label: `${t} · ${taughtOf(code)[t]?.length ?? 0}` }))}
                            value={picking?.code === code ? picking.type : null}
                            onChange={(t) => {
                              setPicking(picking?.code === code && picking.type === t ? null : { code, type: t });
                              // The classes are picked on the timetable above, which the compact view opens as a page.
                              if (compact) setFull(true);
                              else gridTop.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
                            }}
                          />
                        )
                      }
                    >
                      {ta && <Badge tone="accent">TA</Badge>}
                      <span className="min-w-0 truncate text-muted">
                        {(!l || l.status === 'loading') && (
                          <span className="loading-line inline-block w-40 max-w-full">
                            <span className="sr-only">Loading classes...</span>
                          </span>
                        )}
                        {l?.status === 'error' && l.message}
                        {l?.status === 'ready' && <span className="reveal-data">{l.detail.title}</span>}
                      </span>
                      {l?.status === 'ready' && !l.lessons.length && (
                        <Badge className="shrink-0 whitespace-nowrap font-medium text-muted" title={`No classes listed for ${sem.label}`}>
                          No classes
                        </Badge>
                      )}
                    </CourseRow>
                  );
                })}
              </ul>
            </Card>
            <Card className="flex flex-col gap-2 p-3 sm:p-4">
              <h2 className="m-0 text-sm font-semibold">Exams</h2>
              <ul className="m-0 flex list-none flex-col p-0 text-[13px]">
                {exams.map((e) => (
                  <CourseRow key={e.code} code={e.code} colour={colourOf(e.code)} lit={lit === e.code} onLit={onLit} className={examClash(e) ? 'font-semibold text-bad' : ''}>
                    {examClash(e) && <span>clash</span>}
                    <span className={cn('ml-auto whitespace-nowrap', !examClash(e) && 'text-muted')}>
                      {new Date(e.date).toLocaleString('en-SG', {
                        timeZone: 'Asia/Singapore',
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                        hourCycle: 'h23',
                      })}
                    </span>
                  </CourseRow>
                ))}
                {exams.length === 0 && <li className="text-muted">No exam dates listed for these courses.</li>}
              </ul>
              {exams.length > 0 && noExam.length > 0 && <p className="m-0 text-xs text-muted">No exam date: {noExam.join(', ')}</p>}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

const ROW_BUTTON = 'inline-flex size-11 items-center justify-center rounded-lg text-xs font-semibold text-muted hover:bg-ink/5 hover:text-ink aria-pressed:text-accent sm:size-8';

/** A course in the lists under the timetable. Pointing at it lights up its classes; its name or date makes way for the buttons. */
function CourseRow({
  code,
  colour,
  lit,
  onLit,
  bold,
  off,
  actions,
  below,
  className,
  children,
}: {
  code: string;
  colour: string;
  lit: boolean;
  onLit: (code: string, on: boolean) => void;
  bold?: boolean;
  /** Hidden from the timetable. */
  off?: boolean;
  actions?: ReactNode;
  below?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <li
      onPointerEnter={(e) => isHover(e) && onLit(code, true)}
      onPointerLeave={(e) => isHover(e) && onLit(code, false)}
      className={cn('-mx-1.5 rounded-lg px-1.5 transition-colors', className)}
      style={lit ? { background: `color-mix(in srgb, ${colour} 10%, transparent)` } : undefined}
    >
      <div className="flex min-h-11 items-center gap-2 sm:min-h-8">
        {/* Same colour as the course in the timetable; an outline when it is hidden there. */}
        <span aria-hidden className="size-3 shrink-0 rounded-sm" style={off ? { border: `1.5px solid ${colour}` } : { background: colour }} />
        <CourseLink
          code={code}
          beside
          className={cn('min-h-11 shrink-0 sm:min-h-8', bold && 'font-bold', off && 'text-muted')}
          onOpenChange={(o) => {
            setOpen(o);
            onLit(code, o);
          }}
        />
        <span className={cn('flex min-w-0 flex-1 items-center gap-2 motion-safe:transition motion-safe:duration-150', open && 'translate-x-3 opacity-0', off && 'opacity-60')}>
          {children}
        </span>
        {actions && <span className="-mr-1.5 flex shrink-0 items-center">{actions}</span>}
      </div>
      {below}
    </li>
  );
}
