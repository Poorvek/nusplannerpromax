import { buildSemesters, emptyPlan, newModule } from '@plannerpromax/domain';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/toaster';
import { db } from '@/lib/db';
import * as ics from '@/lib/ics';
import { plans } from '@/lib/plans';
import { LAYOUT_KEY } from './layout';
import * as timetableExport from './timetable-export';
import { TimetableView } from './timetable-view';

vi.mock('@/lib/nusmods', () => ({
  getModule: async (_year: number, code: string) => ({
    acadYear: '2025-2026',
    value: {
      acadYear: '2025-2026',
      moduleCode: code,
      title: 'Test course',
      moduleCredit: code === 'CS1010' ? 6 : 4,
      semesterData: [
        {
          semester: 1,
          ...(code === 'ST2334' && { examDate: '2025-11-24T01:00:00.000Z', examDuration: 120 }),
          timetable:
            code === 'CFG1002'
              ? []
              : code === 'ST2334'
                ? ['30', '31', '32'].flatMap((classNo, i) => [
                    { classNo, lessonType: 'Tutorial', day: 'Friday', startTime: `${13 + i}00`, endTime: `${14 + i}00`, venue: 'S16-0522', weeks: [3] },
                    {
                      classNo,
                      lessonType: 'Tutorial',
                      day: 'Friday',
                      startTime: `${13 + i}00`,
                      endTime: `${14 + i}00`,
                      venue: 'S16-06118',
                      weeks: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
                    },
                  ])
                : [{ classNo: '1', lessonType: 'Lecture', day: 'Monday', startTime: '1000', endTime: '1200', venue: 'LT1', weeks: [1, 2, 3] }],
        },
      ],
    },
  }),
}));

const semesters = buildSemesters(2025);
const plan = emptyPlan({ id: 'p1', name: 'Test', matricYear: 2025, currentSem: 'Y1S1', modules: [newModule({ id: 'm1', code: 'CS1010', sem: 'Y1S1', title: 'Intro', units: 4 })] });

describe('TimetableView layout', () => {
  beforeEach(() => localStorage.clear());
  afterEach(async () => {
    cleanup();
    await db.plans.clear();
    await db.snapshots.clear();
    await db.meta.clear();
  });

  it('switches between vertical and horizontal and remembers the choice', async () => {
    const { container, unmount } = render(<TimetableView plan={plan} semesters={semesters} />);
    const grid = () => container.querySelector('[data-layout]')!;
    await screen.findByRole('button', { name: /CS1010 Lecture 1, Monday 10 to 12/ });
    expect(grid().getAttribute('data-layout')).toBe('vertical');

    fireEvent.click(screen.getByRole('radio', { name: 'Horizontal timetable' }));
    expect(grid().getAttribute('data-layout')).toBe('horizontal');
    expect(localStorage.getItem(LAYOUT_KEY)).toBe('horizontal');
    expect(screen.getByRole('button', { name: /CS1010 Lecture 1, Monday 10 to 12/ })).toBeTruthy();

    unmount();
    const again = render(<TimetableView plan={plan} semesters={semesters} />);
    await waitFor(() => expect(again.container.querySelector('[data-layout]')!.getAttribute('data-layout')).toBe('horizontal'));

    fireEvent.click(screen.getByRole('radio', { name: 'Vertical timetable' }));
    expect(localStorage.getItem(LAYOUT_KEY)).toBe('vertical');
  });

  it.each(['horizontal', 'vertical'])('persists only the latest ST2334 tutorial in the %s timetable', async (layout) => {
    localStorage.setItem(LAYOUT_KEY, layout);
    const stored = await plans.create({ name: 'Isolated timetable', matricYear: 2025, currentSem: 'Y1S1', modules: [newModule({ id: 'st2334', code: 'ST2334', sem: 'Y1S1' })] });
    function SavedTimetable() {
      const current = useLiveQuery(() => db.plans.get(stored.id), [stored.id]);
      return current ? <TimetableView plan={current} semesters={semesters} /> : null;
    }
    const { container, unmount } = render(<SavedTimetable />);
    await screen.findAllByRole('button', { name: /ST2334 Tutorial 30,/ });
    for (const classNo of ['31', '32', '30']) {
      fireEvent.click(container.querySelector<HTMLButtonElement>('.lesson')!);
      // The room of the lesson tapped stays one tap away while switching.
      expect(await screen.findByRole('button', { name: 'Directions' })).toBeTruthy();
      fireEvent.click(screen.getAllByRole('button', { name: new RegExp(`ST2334 Tutorial ${classNo},.*swap to this class`) })[0]!);
      await waitFor(() => {
        const blocks = container.querySelectorAll('.lesson');
        expect(blocks).toHaveLength(2);
        for (const block of blocks) expect(block.getAttribute('aria-label')).toContain(`Tutorial ${classNo},`);
        expect(container.querySelector('[data-state="ghost"]')).toBeNull();
      });
      expect((await db.plans.get(stored.id))?.timetable.Y1S1?.modules.ST2334).toEqual({ Tutorial: classNo });
    }
    unmount();
    render(<SavedTimetable />);
    expect(await screen.findAllByRole('button', { name: /ST2334 Tutorial 30,/ })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /ST2334 Tutorial 31,/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /ST2334 Tutorial 32,/ })).toBeNull();
  });

  it('does not light up a course after a tap on a phone, which also reports a mouse', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(hover: none)', addEventListener: () => {}, removeEventListener: () => {} }));
    try {
      render(<TimetableView plan={{ ...plan, modules: [newModule({ id: 'a', code: 'CS1010', sem: 'Y1S1' })] }} semesters={semesters} />);
      const lecture = await screen.findByRole('button', { name: /CS1010 Lecture 1/ });
      const row = within(screen.getByRole('heading', { name: 'Courses this semester' }).parentElement!).getByRole('listitem');
      fireEvent.pointerEnter(row, { pointerType: 'touch' });
      fireEvent.pointerLeave(row, { pointerType: 'touch' });
      fireEvent.pointerEnter(row, { pointerType: 'mouse' });
      expect(lecture.getAttribute('data-lit')).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('lights up a course pointed at in the lists, and names courses without classes or exams', async () => {
    const modules = ['CS1010', 'ST2334', 'CFG1002'].map((code) => newModule({ id: code, code, sem: 'Y1S1' }));
    render(<TimetableView plan={{ ...plan, modules }} semesters={semesters} />);
    const lecture = await screen.findByRole('button', { name: /CS1010 Lecture 1/ });
    const tutorial = await screen.findByRole('button', { name: /ST2334 Tutorial .*S16-0522/ });
    const lit = () => [lecture, tutorial].map((b) => b.getAttribute('data-lit'));
    const rows = within(screen.getByRole('heading', { name: 'Courses this semester' }).parentElement!).getAllByRole('listitem');

    fireEvent.pointerEnter(rows[0]!, { pointerType: 'mouse' });
    expect(lit()).toEqual(['on', 'off']);
    // Nothing to light up: the timetable stays as it is.
    fireEvent.pointerEnter(rows[2]!, { pointerType: 'mouse' });
    expect(lit()).toEqual([null, null]);
    fireEvent.pointerLeave(rows[2]!, { pointerType: 'mouse' });

    expect(rows[2]!.textContent).toContain('CFG1002Test courseNo classes');
    expect(await screen.findByText('No exam date: CS1010, CFG1002')).toBeTruthy();
  });

  /** A saved plan, shown live. */
  async function live(modules: string[], timetable = {}) {
    const stored = await plans.create({
      name: 'Live',
      matricYear: 2025,
      currentSem: 'Y1S1',
      modules: modules.map((code) => newModule({ id: code, code, sem: 'Y1S1' })),
      timetable,
    });
    function Live() {
      const current = useLiveQuery(() => db.plans.get(stored.id), [stored.id]);
      return (
        <>
          {current && <TimetableView plan={current} semesters={semesters} />}
          <Toaster planId={stored.id} />
        </>
      );
    }
    render(<Live />);
    return async () => (await db.plans.get(stored.id))!;
  }

  it('hides a course from the timetable but keeps it in the plan and its exam', async () => {
    const saved = await live(['CS1010', 'ST2334']);
    await screen.findByRole('button', { name: /CS1010 Lecture 1/ });
    fireEvent.click(screen.getByRole('button', { name: 'Hide ST2334' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /ST2334 Tutorial/ })).toBeNull());
    expect(screen.getByRole('button', { name: /CS1010 Lecture 1/ })).toBeTruthy();
    expect((await saved()).modules).toHaveLength(2);
    expect((await saved()).timetable.Y1S1?.hidden).toEqual(['ST2334']);
    expect(within(screen.getByRole('heading', { name: 'Exams' }).parentElement!).getByText('ST2334')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Hide ST2334' }));
    expect((await screen.findAllByRole('button', { name: /ST2334 Tutorial/ })).length).toBeGreaterThan(0);
    expect((await saved()).timetable.Y1S1?.hidden).toEqual([]);
  });

  it('teaches any number of classes, outside the plan', async () => {
    const saved = await live(['ST2334']);
    await screen.findAllByRole('button', { name: /ST2334 Tutorial 30,/ });
    fireEvent.click(screen.getByRole('button', { name: 'Teach ST2334 instead' }));
    await waitFor(async () => expect((await saved()).modules).toHaveLength(0));
    expect((await saved()).timetable.Y1S1?.ta).toEqual({ ST2334: { Tutorial: ['30'] } });
    // No exam to sit for a course being taught.
    expect(await screen.findByText('No exam dates listed for these courses.')).toBeTruthy();

    fireEvent.click(await screen.findByRole('radio', { name: 'Tutorial · 1' }));
    fireEvent.click(screen.getAllByRole('button', { name: /ST2334 Tutorial 32,.*add this class/ })[0]!);
    expect(await screen.findByRole('radio', { name: 'Tutorial · 2' })).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: /ST2334 Tutorial 30,.*Tap to remove/ })[0]!);
    await waitFor(async () => expect((await saved()).timetable.Y1S1?.ta).toEqual({ ST2334: { Tutorial: ['32'] } }));

    fireEvent.click(screen.getByRole('button', { name: 'Remove ST2334 from your timetable' }));
    expect(await screen.findByText(/No courses in Y1 Sem 1 yet/)).toBeTruthy();
  });

  it('removes a course from the plan', async () => {
    const saved = await live(['CS1010', 'ST2334'], { Y1S1: { modules: { ST2334: { Tutorial: '31' } }, hidden: ['ST2334'] } });
    fireEvent.click(await screen.findByRole('button', { name: 'Remove ST2334 from your plan' }));
    await waitFor(async () => expect((await saved()).modules.map((m) => m.code)).toEqual(['CS1010']));
    expect((await saved()).timetable.Y1S1).toEqual({ modules: {}, hidden: [] });
    await plans.undo((await saved()).id);
    expect((await saved()).modules).toHaveLength(2);
  });

  it('goes back to taking a course, just as it was in the plan', async () => {
    const saved = await live(['ST2334'], { Y1S1: { modules: { ST2334: { Tutorial: '31' } } } });
    await screen.findAllByRole('button', { name: /ST2334 Tutorial 31,/ });
    const before = (await saved()).modules;
    fireEvent.click(screen.getByRole('button', { name: 'Teach ST2334 instead' }));
    await waitFor(async () => expect((await saved()).modules).toHaveLength(0));
    fireEvent.click(await screen.findByRole('button', { name: 'Take ST2334 instead' }));
    await waitFor(async () => expect((await saved()).modules).toEqual(before));
    expect((await saved()).timetable.Y1S1).toEqual({ modules: { ST2334: { Tutorial: '31' } }, ta: {}, taken: {} });
    expect(await screen.findByRole('button', { name: 'Teach ST2334 instead' })).toBeTruthy();
  });

  it('takes a course that was only ever taught, by adding it to the plan', async () => {
    const saved = await live([], { Y1S1: { modules: {}, ta: { ST2334: { Tutorial: ['30'] } } } });
    fireEvent.click(await screen.findByRole('button', { name: 'Take ST2334 instead' }));
    await waitFor(async () => expect((await saved()).modules).toMatchObject([{ code: 'ST2334', sem: 'Y1S1' }]));
  });

  it('imports hidden and taught courses from a NUSMods link', async () => {
    const saved = await live(['CS1010']);
    fireEvent.click(await screen.findByRole('button', { name: 'Share / import' }));
    fireEvent.change(screen.getByLabelText('NUSMods share link'), {
      target: { value: 'https://nusmods.com/timetable/sem-1/share?CS1010=LEC:1&ST2334=TUT:(0,2)&hidden=CS1010,MA1521&ta=ST2334' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Import$/ }));
    await screen.findByText(/Imported 1 course.*Teaching: ST2334/);
    expect((await saved()).timetable.Y1S1).toMatchObject({ hidden: ['CS1010'], ta: { ST2334: { Tutorial: ['30', '31'] } } });
    expect((await saved()).modules.map((m) => m.code)).toEqual(['CS1010']);
  });

  it('says a copied NUSMods link is copied in the pop-up note, with nothing to undo', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard: { writeText } }));
    await live(['CS1010']);
    await screen.findByRole('button', { name: /CS1010 Lecture 1/ });
    fireEvent.click(screen.getByRole('button', { name: 'Share / import' }));
    fireEvent.click(screen.getByRole('button', { name: 'Copy NUSMods link' }));
    const said = await screen.findByText('Link copied.');
    expect(said.closest('.dock-notice')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('nusmods.com'));
    vi.unstubAllGlobals();
  });

  it('saves the normal timetable with its exams from the share menu', async () => {
    const saved = vi.spyOn(timetableExport, 'saveTimetable').mockResolvedValue();
    await live(['CS1010', 'ST2334'], { Y1S1: { modules: { ST2334: { Tutorial: '30' } }, hidden: ['ST2334'] } });
    await screen.findByRole('button', { name: /CS1010 Lecture 1/ });
    fireEvent.click(screen.getByRole('button', { name: 'Share / import' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Save timetable' })).getByRole('button', { name: 'PDF' }));
    expect(await screen.findByText('Timetable saved.')).toBeTruthy();
    const [kind, page, name] = saved.mock.calls[0]!;
    expect([kind, name, page.title, page.layout, page.paper]).toEqual(['PDF', 'Y1S1-timetable', 'Y1 Sem 1 timetable', 'vertical', 'light']);
    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Save timetable' })).getByRole('button', { name: 'PNG' }));
    await waitFor(() => expect(saved.mock.calls[1]?.[1].paper).toBe('dark'));
    // A hidden course gives up its classes, but its exam still has to be sat.
    expect(page.lessons.map((p) => p.code)).toEqual(['CS1010']);
    expect(page.exams).toMatchObject([{ code: 'ST2334', title: 'Test course', clash: false }]);
    saved.mockRestore();
  });

  it('says so when a semester has no dates to add to a calendar', async () => {
    const saved = vi.spyOn(ics, 'saveIcs').mockReturnValue();
    await live(['CS1010']);
    await screen.findByRole('button', { name: /CS1010 Lecture 1/ });
    fireEvent.click(screen.getByRole('button', { name: 'Share / import' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add to calendar' }));
    expect(await screen.findByText('NUS has not published the dates for this semester yet.')).toBeTruthy();
    expect(saved).not.toHaveBeenCalled();
    saved.mockRestore();
  });

  it('adds the exam to a calendar, naming the courses without dates', async () => {
    const saved = vi.spyOn(ics, 'saveIcs').mockReturnValue();
    await live(['CS1010', 'ST2334']);
    await screen.findByRole('button', { name: /CS1010 Lecture 1/ });
    fireEvent.click(screen.getByRole('button', { name: 'Share / import' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add to calendar' }));
    expect(await screen.findByText('Calendar file ready, without lessons for CS1010, ST2334.')).toBeTruthy();
    const [file, name] = saved.mock.calls[0]!;
    expect(name).toBe('Y1S1-timetable');
    expect(file).toContain('SUMMARY:ST2334 exam');
    saved.mockRestore();
  });

  it('follows a shorter plan without keeping a missing semester selected', async () => {
    const long = { ...plan, currentSem: 'Y4S2' };
    const { rerender } = render(<TimetableView plan={long} semesters={semesters} />);
    rerender(<TimetableView plan={{ ...plan, durationYears: 1 }} semesters={buildSemesters(2025, 1)} />);
    expect((await screen.findByRole('radio', { name: 'Y1 Sem 1' })).getAttribute('aria-checked')).toBe('true');
  });

  it('does not offer an exchange semester after it is marked away', () => {
    const { rerender } = render(<TimetableView plan={plan} semesters={semesters} />);
    rerender(<TimetableView plan={{ ...plan, exchangeSems: ['Y1S1'] }} semesters={semesters} />);
    expect(screen.getByRole('radio', { name: 'Y1 Sem 2' }).getAttribute('aria-checked')).toBe('true');
  });

  it('shows a useful empty state when every regular semester is on exchange', () => {
    render(<TimetableView plan={{ ...plan, exchangeSems: semesters.filter((s) => s.type !== 3).map((s) => s.id) }} semesters={semesters} />);
    expect(screen.getByText(/No NUS semesters available/)).toBeTruthy();
  });

  it('includes a year-long course in both semesters of its split', async () => {
    const split = { ...plan, currentSem: 'Y1S2', modules: [{ ...plan.modules[0]!, split: { Y1S1: 2, Y1S2: 2 } }] };
    render(<TimetableView plan={split} semesters={semesters} />);
    expect(await screen.findByText('CS1010')).toBeTruthy();
    expect(screen.queryByText(/No courses in Y1 Sem 2 yet/)).toBeNull();
  });

  it('imports the actual course credits and reports only courses applied to this semester', async () => {
    const stored = await plans.create({ name: 'Import test', matricYear: 2025, currentSem: 'Y1S1', modules: [newModule({ id: 'elsewhere', code: 'CS2030', sem: 'Y2S1' })] });
    render(
      <>
        <TimetableView plan={stored} semesters={semesters} />
        <Toaster planId={stored.id} />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Share / import' }));
    fireEvent.change(screen.getByLabelText('NUSMods share link'), { target: { value: 'https://nusmods.com/timetable/sem-1/share?CS1010=LEC:1&CS2030=LEC:1' } });
    fireEvent.click(screen.getByRole('button', { name: /^Import$/ }));
    await screen.findByText(/Imported 1 course/);
    const saved = await db.plans.get(stored.id);
    expect(saved?.modules.find((m) => m.code === 'CS1010')).toMatchObject({ title: 'Test course', units: 6, sem: 'Y1S1' });
    expect(saved?.modules.find((m) => m.code === 'CS2030')?.sem).toBe('Y2S1');
    expect(saved?.timetable.Y1S1?.modules.CS2030).toBeUndefined();
  });
});
