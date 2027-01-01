import { buildSemesters, emptyPlan, newModule, type Plan, type Slot } from '@plannerpromax/domain';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../../../../packages/curriculum/test/load';
import { CoursePicker } from './course-picker';
import { GroupList } from '../requirements/requirements-view';
import { ModuleSheet } from './module-sheet';

const data = loadConfig();
vi.mock('@/lib/curriculum', () => ({ useCurriculum: () => ({ status: 'ready', data }), catalogueFacts: () => undefined }));
vi.mock('@/lib/nusmods', () => ({
  getModuleList: async () => ({
    value: [
      { moduleCode: 'GEN2062X', title: 'Community Activities for Seniors', semesters: [1, 2] },
      { moduleCode: 'MNO1706X', title: 'Organisational Behaviour', semesters: [1, 2] },
    ],
  }),
  getDroppedModules: async () => [
    { moduleCode: 'AN2204', title: 'Media Anthropology', semesters: [1], lastRan: 'AY25/26' },
    { moduleCode: 'GEN2062X', title: 'Community Activities for Seniors', semesters: [1], lastRan: 'AY24/25' },
  ],
  getModule: async () => {
    throw new Error('offline test');
  },
}));
const saved = vi.hoisted(() => ({ plan: null as Plan | null }));
vi.mock('@/lib/plans', () => ({
  plans: {
    update: async (_id: string, _reason: string, edit: (draft: Plan) => void) => {
      await Promise.resolve();
      edit(saved.plan!);
    },
  },
}));
afterEach(cleanup);
const makePlan = () => emptyPlan({ id: 'p', name: 'P', matricYear: 2025, degreeId: 'soc-bais', currentSem: 'Y2S1' });

function picker(plan: Plan, onAdd?: (pick: unknown) => void, slot?: Slot) {
  saved.plan = plan;
  return render(<CoursePicker plan={plan} semesters={buildSemesters(2025, 4)} facts={() => undefined} open onOpenChange={() => {}} initialSem="Y2S2" onAdd={onAdd} slot={slot} />);
}
async function choose(code: string) {
  fireEvent.change(screen.getByRole('textbox', { name: 'Search courses' }), { target: { value: code } });
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(code) }));
}

/** "Suggest for me" shows what the course will count towards before adding it. */
async function confirmCountsTowards(code: string, expected: string, verb = 'Add') {
  const group = await screen.findByRole('radiogroup', { name: 'Counts towards' });
  // A chosen GE pillar shows on its folded group chip, "GE · Communities & Engagement".
  const picked = within(group).queryByRole('radio', { checked: true })?.textContent ?? within(group).getByRole('button', { name: /·/ }).textContent;
  expect(picked).toContain(expected);
  fireEvent.click(screen.getByRole('button', { name: `${verb} ${code}` }));
}

describe('course category controls', () => {
  it('saves GEN2062X in Y2S2 under Communities & Engagement', async () => {
    const p = makePlan();
    picker(p);
    await choose('GEN2062X');
    await confirmCountsTowards('GEN2062X', 'Communities & Engagement');
    await waitFor(() => expect(p.modules[0]).toMatchObject({ code: 'GEN2062X', sem: 'Y2S2', category: 'GE-CN' }));
  });

  it('respects an explicit category selection in setup callbacks', async () => {
    const onAdd = vi.fn();
    picker(makePlan(), onAdd);
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Count towards' })).getByRole('radio', { name: 'Unrestricted electives' }));
    await choose('GEN2062X');
    await waitFor(() => expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ category: 'UE' })));
  });

  // A course in an unrestricted elective space still counts as what it is (here Cross-disciplinary) while that requirement needs units.
  it.each(['Primary degree', 'Minor: Management'])('handles the allocation for a %s slot', async (programme) => {
    const onAdd = vi.fn();
    picker(makePlan(), onAdd, { id: 's', sem: 'Y2S2', units: 4, category: 'UE', programme, label: 'Pick', detail: '', kind: 'elective', codes: [] });
    await choose('MNO1706X');
    await waitFor(() => expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ category: 'CD' })));
  });

  it('saves manually added MNO1706X as CD', async () => {
    const p = makePlan();
    picker(p);
    await choose('MNO1706X');
    await confirmCountsTowards('MNO1706X', 'Cross-disciplinary courses');
    await waitFor(() => expect(p.modules[0]?.category).toBe('CD'));
  });

  it('lets an existing UE be corrected and displays its matching minor', async () => {
    const p = makePlan();
    p.combination = { secondDegree: null, secondMajors: [], minors: ['minor-management'], totalUnits: null };
    const m = newModule({ id: 'm', code: 'MNO1706X', category: 'UE', sem: 'Y2S2' });
    p.modules = [m];
    saved.plan = p;
    render(<ModuleSheet plan={p} semesters={buildSemesters(2025, 4)} module={m} issues={[]} onClose={() => {}} onMessage={() => {}} />);
    expect(screen.getByText('Minor: Management')).toBeTruthy();
    expect(m.category).toBe('UE');
    const counts = () => within(screen.getByRole('radiogroup', { name: 'Count towards' }));
    // Only the likely choices show at first; the rest sit behind More.
    expect(counts().queryByRole('radio', { name: 'Communities & Engagement' })).toBeNull();
    fireEvent.click(counts().getByRole('radio', { name: /suggested/ }));
    await waitFor(() => expect(m.category).toBe('CD'));
    fireEvent.click(counts().getByRole('button', { name: 'More' }));
    // GE pillars fold into one GE chip that unfolds.
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Count towards' })).getByRole('button', { name: 'GE' }));
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Count towards' })).getByRole('radio', { name: 'Communities & Engagement' }));
    await waitFor(() => expect(m.category).toBe('GE-CN'));
  });
});

describe('removing a space', () => {
  it('lets the student remove a space they don’t need', async () => {
    const p = makePlan();
    const space: Slot = { id: 'sp', sem: 'Y2S2', units: 4, category: 'CORE', programme: 'Specialisation: X', label: 'X course', detail: '', kind: 'basket', codes: ['IS3150'] };
    p.slots = [space];
    saved.plan = p;
    render(<CoursePicker plan={p} semesters={buildSemesters(2025, 4)} facts={() => undefined} open onOpenChange={() => {}} initialSem="Y2S2" slot={space} />);
    fireEvent.click(screen.getByRole('button', { name: /Remove this space/ }));
    await waitFor(() => expect(p.slots).toEqual([]));
  });

  it('is not offered while setting up', () => {
    picker(makePlan(), () => {}, { id: 's', sem: 'Y2S2', units: 4, category: 'UE', programme: 'Primary degree', label: 'Pick', detail: '', kind: 'elective', codes: [] });
    expect(screen.queryByRole('button', { name: /Remove this space/ })).toBeNull();
  });
});

describe('adding a course on its own', () => {
  it('fills the space it fits and closes', async () => {
    const p = makePlan();
    const space: Slot = { id: 's', sem: 'Y2S2', units: 4, category: 'UE', programme: 'Minor: Ageing', label: 'Ageing course', detail: '', kind: 'basket', codes: ['GEN2062X'] };
    p.slots = [space];
    saved.plan = p;
    const close = vi.fn();
    render(<CoursePicker plan={p} semesters={buildSemesters(2025, 4)} facts={() => undefined} open onOpenChange={close} initialSem="Y2S1" />);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Search courses' }), { target: { value: 'GEN2062X' } });
    fireEvent.click(await screen.findByText('GEN2062X'));
    await confirmCountsTowards('GEN2062X', 'Unrestricted electives');
    await waitFor(() => expect(close).toHaveBeenCalledWith(false));
    expect(p.slots).toEqual([]);
    expect(p.modules[0]).toMatchObject({ code: 'GEN2062X', sem: 'Y2S1', programmes: ['Minor: Ageing'] });
  });
});

describe('a course already in the plan', () => {
  it('says which semester it is in and offers to show it', async () => {
    const p = makePlan();
    p.modules = [newModule({ id: 'have', code: 'MNO1706X', sem: 'Y1S2', category: 'CD', title: 'Organisational Behaviour' })];
    const show = vi.fn();
    const close = vi.fn();
    render(<CoursePicker plan={p} semesters={buildSemesters(2025, 4)} facts={() => undefined} open onOpenChange={close} onShowInPlan={show} />);
    await choose('MNO1706X');
    await screen.findByText('Already in your plan, in Y1 Sem 2.');
    fireEvent.click(screen.getByRole('button', { name: 'Show in plan' }));
    expect(close).toHaveBeenCalledWith(false);
    expect(show).toHaveBeenCalledWith('have');
    expect(p.modules).toHaveLength(1);
  });
});

const pickExchange = (kind: string) => {
  fireEvent.click(screen.getByRole('button', { name: /^Exchange/ }));
  fireEvent.click(screen.getByRole('radio', { name: kind }));
};

describe('taking a failed course again', () => {
  it('adds a second attempt in a later semester and leaves the first where it was', async () => {
    const p = makePlan();
    p.modules.push(newModule({ id: 'f', code: 'MNO1706X', sem: 'Y1S1', category: 'UE', grade: 'F', final: true }));
    picker(p);
    await choose('MNO1706X');
    expect(screen.getByText(/taking it again after Y1 Sem 1/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add MNO1706X' }));
    await waitFor(() => expect(p.modules).toHaveLength(2));
    expect(p.modules[0]).toMatchObject({ sem: 'Y1S1', grade: 'F' });
    expect(p.modules[1]).toMatchObject({ sem: 'Y2S2', grade: '' });
  });
});

describe('a planned course taken earlier than suggested', () => {
  const setup = (sem: string, onAdd?: (pick: unknown) => void) => {
    const p = makePlan();
    p.modules = [newModule({ id: 'have', code: 'MNO1706X', sem: 'Y3S2', category: 'CORE', title: 'Organisational Behaviour' })];
    saved.plan = p;
    // NUS runs it in Semester 2 only.
    const facts = () => ({ offered: [2] });
    render(<CoursePicker plan={p} semesters={buildSemesters(2025, 4)} facts={facts} open onOpenChange={() => {}} initialSem={sem} onAdd={onAdd} />);
    return p;
  };

  it('moves to the special term as a summer exchange by default when NUS does not run it then', async () => {
    const p = setup('Y1ST');
    await choose('MNO1706X');
    expect(screen.getByRole('button', { name: 'Exchange · Summer' })).toBeTruthy();
    expect(screen.queryByText(/Only offered/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Move to Y1 Special term' }));
    await waitFor(() => expect(p.modules).toMatchObject([{ id: 'have', sem: 'Y1ST', exchange: true, category: 'CORE' }]));
    expect(p.exchangeSems).toEqual(['Y1ST']);
  });

  it('moves to an earlier semester as an NUS course or a winter exchange', async () => {
    const p = setup('Y1S1');
    await choose('MNO1706X');
    pickExchange('Winter');
    fireEvent.click(screen.getByRole('button', { name: 'Move to Y1 Sem 1' }));
    await waitFor(() => expect(p.modules[0]).toMatchObject({ sem: 'Y1S1', exchange: true, winter: true }));
    expect(p.exchangeSems).toEqual([]);
    cleanup();
    const q = setup('Y1S2');
    await choose('MNO1706X');
    fireEvent.click(screen.getByRole('button', { name: 'Move to Y1 Sem 2' }));
    await waitFor(() => expect(q.modules[0]).toMatchObject({ sem: 'Y1S2', exchange: false }));
  });

  it('switches to the special term when a summer exchange is chosen in a regular semester', async () => {
    const p = setup('Y1S2');
    await choose('MNO1706X');
    pickExchange('Summer');
    fireEvent.click(screen.getByRole('button', { name: 'Move to Y1 Special term' }));
    await waitFor(() => expect(p.modules[0]).toMatchObject({ sem: 'Y1ST', exchange: true }));
    expect(p.exchangeSems).toEqual(['Y1ST']);
  });

  it('works during setup, before the plan exists', async () => {
    const onAdd = vi.fn();
    setup('Y1ST', onAdd);
    await choose('MNO1706X');
    pickExchange('Summer');
    fireEvent.click(screen.getByRole('button', { name: 'Move to Y1 Special term' }));
    expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ code: 'MNO1706X', sem: 'Y1ST', taken: 'exchange' }));
  });
});

describe('mapping on exchange', () => {
  it('moves a core course planned later into the exchange semester, and the space takes its place', async () => {
    const p = makePlan();
    p.currentSem = 'Y2S2';
    p.exchangeSems = ['Y3S1'];
    p.modules = [newModule({ id: 'core', code: 'MNO1706X', sem: 'Y3S2', category: 'CORE', title: 'Organisational Behaviour' })];
    const space: Slot = {
      id: 'ex',
      sem: 'Y3S1',
      units: 4,
      category: 'UE',
      programme: 'Primary degree',
      label: 'Unrestricted electives',
      detail: 'Exchange, mapped to Unrestricted electives.',
      kind: 'exchange',
      codes: [],
    };
    p.slots = [space];
    saved.plan = p;
    render(<CoursePicker plan={p} semesters={buildSemesters(2025, 4)} facts={() => undefined} open onOpenChange={() => {}} initialSem="Y3S1" slot={space} />);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Search courses' }), { target: { value: 'MNO1706X' } });
    fireEvent.click(await screen.findByText('Moves here'));
    await waitFor(() => expect(p.modules[0]).toMatchObject({ sem: 'Y3S1', exchange: true, grading: 'EXCH', category: 'CORE' }));
    expect(p.slots[0]).toMatchObject({ sem: 'Y3S2', kind: 'elective' });
  });
});

describe('grade field in the course sheet', () => {
  const sheet = (m: ReturnType<typeof newModule>, extra: { csu?: boolean } = {}) => {
    const p = makePlan();
    p.currentSem = 'Y2S2';
    p.modules = [m];
    saved.plan = p;
    render(<ModuleSheet plan={p} semesters={buildSemesters(2025, 4)} module={m} issues={[]} onClose={() => {}} onMessage={() => {}} {...extra} />);
  };

  it('offers only CS/CU, and no target, for a CS/CU course', () => {
    sheet(newModule({ id: 'g', code: 'GESS1025', sem: 'Y2S1' }), { csu: true });
    const result = within(screen.getByRole('radiogroup', { name: /Final result/ }));
    expect(result.getByRole('radio', { name: 'CS' })).toBeTruthy();
    expect(result.queryByRole('radio', { name: 'A' })).toBeNull();
    expect(screen.queryByText(/target/i)).toBeNull();
  });

  it('opens a past semester on Result, still lets a target be set, and gives a future one a target only', () => {
    sheet(newModule({ id: 'p', code: 'BT2102', sem: 'Y2S1' }));
    expect(screen.getByRole('radiogroup', { name: 'Final result for BT2102' })).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Target' }));
    expect(screen.getByRole('radiogroup', { name: 'Target grade for BT2102' })).toBeTruthy();
    cleanup();
    sheet(newModule({ id: 'f', code: 'IS3221', sem: 'Y3S1' }));
    expect(screen.getByText('Target grade')).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Result' })).toBeNull();
  });

  it('shows only the result once it is recorded', () => {
    sheet(newModule({ id: 'p', code: 'BT2102', sem: 'Y2S1', grade: 'A', final: true }));
    expect(screen.getByRole('radiogroup', { name: 'Final result for BT2102' })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Target' })).toBeNull();
  });
});

describe('partial minor choices', () => {
  it('shows a recognised course without calling the whole choice group not in plan', () => {
    render(<GroupList groups={[{ id: 'g', name: 'Foundation basket', codes: ['MNO1706X', 'MKT1705X'], choose: 2, matched: ['MNO1706X'], status: 'missing' }]} onAdd={() => {}} />);
    expect(screen.getByText('Partly planned')).toBeTruthy();
    expect(screen.getByText('1 of 2 picked: MNO1706X')).toBeTruthy();
    expect(screen.queryByText('Not in plan')).toBeNull();
  });
});

describe('using a space for another requirement', () => {
  const minor: Slot = {
    id: 'minor',
    sem: 'Y2S2',
    units: 4,
    category: 'UE',
    programme: 'Minor: Entrepreneurship',
    label: 'Entrepreneurship: Advanced',
    detail: '',
    kind: 'basket',
    codes: ['GEN2062X'],
  };
  const major: Slot = {
    id: 'major',
    sem: 'Y3S1',
    units: 4,
    category: 'MAJ',
    programme: 'Primary degree',
    label: 'Major / programme requirements',
    detail: '',
    kind: 'elective',
    codes: [],
  };

  it('fills the other requirement here and moves this one to its semester', async () => {
    const p = { ...makePlan(), slots: [minor, { ...major, codes: ['MNO1706X'] }].map((x) => ({ ...x })) };
    picker(p, undefined, minor);
    fireEvent.click(screen.getByRole('button', { name: 'Search all courses' }));
    await choose('MNO1706X');
    // The course doesn't fit this space, so the picker asks where it counts, with the space it fits picked.
    expect(screen.getByRole('radio', { name: 'Major / programme requirements' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('Entrepreneurship: Advanced moves to Y3 Sem 1.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add MNO1706X' }));
    await waitFor(() => expect(p.modules[0]).toMatchObject({ code: 'MNO1706X', sem: 'Y2S2', category: 'MAJ' }));
    expect(p.slots).toEqual([expect.objectContaining({ id: 'minor', sem: 'Y3S1' })]);
  });

  it('after a course that does not fit, suggests the unrestricted elective space', async () => {
    const ue: Slot = { id: 'ue', sem: 'Y3S2', units: 4, category: 'UE', programme: 'Primary degree', label: 'Unrestricted electives', detail: '', kind: 'elective', codes: [] };
    const p = { ...makePlan(), slots: [major, ue].map((x) => ({ ...x })) };
    picker(p, undefined, major);
    await choose('GEN2062X');
    expect(screen.getByRole('radio', { name: 'Unrestricted electives' }).getAttribute('aria-checked')).toBe('true');
  });

  it('in a past semester, offers past spaces too', async () => {
    const p = {
      ...makePlan(),
      slots: [
        { ...minor, sem: 'Y1S2' },
        { ...major, sem: 'Y1S1', codes: ['MNO1706X'] },
      ].map((x) => ({ ...x })),
    };
    picker(p, undefined, p.slots[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Search all courses' }));
    await choose('MNO1706X');
    expect(screen.getByRole('radio', { name: 'Major / programme requirements' }).getAttribute('aria-checked')).toBe('true');
  });

  it('with no space that fits, says where this requirement goes', async () => {
    const p = { ...makePlan(), slots: [minor, major].map((x) => ({ ...x })) };
    picker(p, undefined, minor);
    fireEvent.click(screen.getByRole('button', { name: 'Search all courses' }));
    await choose('MNO1706X');
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByText('Entrepreneurship: Advanced moves to “Still to schedule”.')).toBeTruthy();
  });

  it('takes any course and leaves this requirement with no semester', async () => {
    const p = { ...makePlan(), slots: [minor, major].map((x) => ({ ...x })) };
    picker(p, undefined, minor);
    fireEvent.click(screen.getByRole('button', { name: 'Search all courses' }));
    await choose('MNO1706X');
    fireEvent.click(screen.getByRole('button', { name: 'Add MNO1706X' }));
    await waitFor(() => expect(p.modules[0]).toMatchObject({ code: 'MNO1706X', sem: 'Y2S2' }));
    expect(p.slots.find((x) => x.id === 'minor')?.sem).toBeNull();
    expect(p.slots.find((x) => x.id === 'major')?.sem).toBe('Y3S1');
  });
});

describe('course sheet grades', () => {
  const open = (m: ReturnType<typeof newModule>) => {
    const p = makePlan();
    p.modules = [m];
    saved.plan = p;
    render(<ModuleSheet plan={p} semesters={buildSemesters(2025, 4)} module={m} issues={[]} onClose={() => {}} onMessage={() => {}} />);
  };

  it('offers Replace course for a planned course, not for an exempted one', () => {
    open(newModule({ id: 'a', code: 'IS4250', sem: 'Y4S1' }));
    expect(screen.getByRole('button', { name: 'Replace course' })).toBeTruthy();
    cleanup();
    open(newModule({ id: 'e', code: 'IS1108', sem: 'Y0S1', grading: 'CSU', grade: 'EXE', final: true }));
    expect(screen.queryByRole('button', { name: 'Replace course' })).toBeNull();
  });

  it('asks for a target on a course still to come', () => {
    open(newModule({ id: 'a', code: 'IS4250', sem: 'Y4S1' }));
    expect(screen.getByRole('radiogroup', { name: 'Target grade for IS4250' })).toBeTruthy();
    expect(screen.queryByRole('radiogroup', { name: 'Final result for IS4250' })).toBeNull();
  });

  it('offers only CS and CU for a CS/CU course, and S/U for a letter grade', async () => {
    open(newModule({ id: 'b', code: 'CFG1002', sem: 'Y1S1', grading: 'CSU', grade: 'CS', final: true }));
    const results = within(screen.getByRole('radiogroup', { name: 'Final result for CFG1002' }));
    expect(results.getAllByRole('radio').map((r) => r.textContent)).toEqual(['Not yet', 'CS', 'CU']);
    cleanup();
    const m = newModule({ id: 'c', code: 'BT1101', sem: 'Y1S2', grade: 'C+', final: true });
    open(m);
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'S/U for BT1101' })).getByRole('radio', { name: 'S/U it' }));
    await waitFor(() => expect(m.su).toBe(true));
  });
});

describe('progress rings', () => {
  it("show what's left in the major and a specialisation, and list a specialisation's courses on tap", async () => {
    const p = makePlan();
    p.combination = { secondDegree: null, secondMajors: [], minors: [], specialisations: ['spec-soc-bais-digital-product-and-platform-management'], totalUnits: null };
    picker(p);
    const rings = await screen.findByRole('group', { name: "What's left to pick" });
    expect(within(rings).getByRole('button', { name: /^Major: \d+u left/ })).toBeTruthy();
    const spec = within(rings).getByRole('button', { name: /Digital Product and Platform Management: 20u left/ });
    fireEvent.click(spec);
    expect(spec.getAttribute('aria-pressed')).toBe('true');
    expect(await screen.findByText('IS4233')).toBeTruthy();
  });
});

describe('on a phone', () => {
  beforeEach(() => vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(max-width: 639px)', addEventListener: () => {}, removeEventListener: () => {} })));
  afterEach(() => vi.unstubAllGlobals());
  const search = () => screen.getByRole('textbox', { name: 'Search courses' });

  it('keeps the semester and category behind buttons, and applies what is chosen there', async () => {
    const onAdd = vi.fn();
    picker(makePlan(), onAdd);
    expect(document.activeElement).not.toBe(search());
    expect(screen.queryByRole('radiogroup')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add to Y2 Sem 2' }));
    fireEvent.click(screen.getByRole('radio', { name: /^Y3 Sem 1/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Counts as Suggest' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Unrestricted electives' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    await screen.findByRole('button', { name: 'Counts as Unrestricted electives' });
    await choose('GEN2062X');
    await waitFor(() => expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ category: 'UE', sem: 'Y3S1' })));
  });

  it('hides everything but the results while searching, until Cancel', async () => {
    picker(makePlan());
    fireEvent.focus(search());
    expect(screen.queryByRole('button', { name: 'Add to Y2 Sem 2' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
    fireEvent.change(search(), { target: { value: 'GEN2062X' } });
    expect(await screen.findByRole('button', { name: /GEN2062X/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect((search() as HTMLInputElement).value).toBe('');
    expect(screen.getByRole('button', { name: 'Add to Y2 Sem 2' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
  });
});

describe('courses not offered this year', () => {
  const exchangeSlot = (o: Partial<Slot> = {}): Slot => ({
    id: 'ex',
    sem: 'Y2S2',
    units: 4,
    category: 'UE',
    programme: '',
    label: 'Exchange course',
    detail: '',
    kind: 'exchange',
    codes: [],
    ...o,
  });

  it('can be mapped on exchange, and say when they last ran', async () => {
    const p = { ...makePlan(), exchangeSems: ['Y2S2'] };
    picker(p, undefined, exchangeSlot());
    fireEvent.change(screen.getByRole('textbox', { name: 'Search courses' }), { target: { value: 'AN2204' } });
    const row = await screen.findByRole('button', { name: /AN2204/ });
    expect(row.textContent).toContain('Last ran AY25/26');
    fireEvent.click(row);
    await waitFor(() => expect(p.modules[0]).toMatchObject({ code: 'AN2204', sem: 'Y2S2', exchange: true }));
  });

  it('stay out of a normal search', async () => {
    picker(makePlan());
    fireEvent.change(screen.getByRole('textbox', { name: 'Search courses' }), { target: { value: 'an' } });
    await screen.findByRole('button', { name: /MNO1706X/ });
    expect(screen.queryByRole('button', { name: /AN2204/ })).toBeNull();
  });

  it('gives an exchange space the old semester of a later requirement cleared on exchange', async () => {
    const later = exchangeSlot({ id: 'later', sem: 'Y3S1', label: 'Elective', kind: 'elective', programme: 'Primary degree' });
    const p = { ...makePlan(), exchangeSems: ['Y2S2'], slots: [exchangeSlot(), later] };
    picker(p, undefined, { ...later, sem: 'Y2S2', kind: 'exchange' });
    await choose('AN2204');
    await waitFor(() => expect(p.modules).toHaveLength(1));
    expect(p.slots).toEqual([expect.objectContaining({ id: 'ex', sem: 'Y3S1', kind: 'elective' })]);
  });
});

describe('replacing courses', () => {
  it('swaps an elective for a minor course in its semester, and the minor’s space becomes the elective one', async () => {
    const p = makePlan();
    const old = newModule({ id: 'old', code: 'PL1101E', sem: 'Y3S1', units: 4, category: 'UE' });
    p.modules = [old];
    const space: Slot = { id: 'm', sem: 'Y4S2', units: 4, category: 'UE', programme: 'Minor: Management', label: 'Management', detail: '', kind: 'basket', codes: ['MNO1706X'] };
    p.slots = [space];
    saved.plan = p;
    render(
      <CoursePicker
        plan={p}
        semesters={buildSemesters(2025, 4)}
        facts={() => undefined}
        open
        onOpenChange={() => {}}
        initialSem="Y3S1"
        replacing={old}
        slot={{ ...space, id: 'req', sem: null }}
      />,
    );
    await choose('MNO1706X');
    await waitFor(() => expect(p.modules).toMatchObject([{ code: 'MNO1706X', sem: 'Y3S1', category: 'UE', programmes: ['Minor: Management'] }]));
    expect(p.slots).toMatchObject([{ sem: 'Y4S2', units: 4, category: 'UE', programme: 'Primary degree', label: 'Unrestricted electives', codes: [] }]);
  });

  it.each(['Y1S1', 'Y2S2'])('replaces a graded course into %s without copying its grade, filling the open space it now fits', async (target) => {
    const p = makePlan();
    const original = newModule({ id: 'old', code: 'IS1108', sem: 'Y1S1', final: true, grade: 'A', su: true });
    p.modules = [original];
    const spare: Slot = { id: 's', sem: 'Y1S1', units: 4, category: 'UE', programme: 'Primary degree', label: 'Pick', detail: '', kind: 'elective', codes: [] };
    p.slots = [spare, { ...spare, id: 'cd', category: 'CD' }];
    saved.plan = p;
    render(<CoursePicker plan={p} semesters={buildSemesters(2025, 4)} facts={() => undefined} open onOpenChange={() => {}} initialSem={target} replacing={original} />);
    await choose('MNO1706X');
    await confirmCountsTowards('MNO1706X', 'Cross-disciplinary courses', 'Replace with');
    await waitFor(() => expect(p.modules).toHaveLength(1));
    await waitFor(() => expect(p.modules[0]?.code).toBe('MNO1706X'));
    expect(p.modules[0]).toMatchObject({ sem: target, grade: '', final: false, su: false });
    expect(p.slots).toEqual([spare]);
  });

  it('leaves spaces alone when the replacement meets the same requirement', async () => {
    const p = makePlan();
    const original = newModule({ id: 'old', code: 'IS1108', sem: 'Y1S1', category: 'CD' });
    p.modules = [original];
    const open: Slot = { id: 'cd', sem: 'Y2S2', units: 4, category: 'CD', programme: 'Primary degree', label: 'Pick', detail: '', kind: 'elective', codes: [] };
    p.slots = [open];
    saved.plan = p;
    render(<CoursePicker plan={p} semesters={buildSemesters(2025, 4)} facts={() => undefined} open onOpenChange={() => {}} initialSem="Y1S1" replacing={original} />);
    await choose('MNO1706X');
    await confirmCountsTowards('MNO1706X', 'Cross-disciplinary courses', 'Replace with');
    await waitFor(() => expect(p.modules[0]?.code).toBe('MNO1706X'));
    expect(p.slots).toEqual([open]);
  });

  it('fills the space a swapped-in alternative newly fits, and keeps its category', async () => {
    const p = makePlan();
    const original = newModule({ id: 'old', code: 'MA1521X', sem: 'Y1S1', category: 'CORE', alternatives: ['MNO1706X'] });
    p.modules = [original];
    const same: Slot = { id: 'core', sem: 'Y2S2', units: 4, category: 'CORE', programme: 'Primary degree', label: 'Pick', detail: '', kind: 'elective', codes: [] };
    p.slots = [same, { ...same, id: 'minor', category: 'UE', programme: 'Minor: Management', kind: 'basket', codes: ['MNO1706X'] }];
    saved.plan = p;
    render(<ModuleSheet plan={p} semesters={buildSemesters(2025, 4)} module={original} issues={[]} onClose={() => {}} onMessage={() => {}} />);
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Alternatives to MA1521X' })).getByRole('radio', { name: 'MNO1706X' }));
    await waitFor(() => expect(p.modules[0]).toMatchObject({ code: 'MNO1706X', category: 'CORE', programmes: ['Minor: Management'] }));
    expect(p.slots).toEqual([same]);
  });

  it('keeps a replacement for a winter exchange course in the winter break', async () => {
    const p = makePlan();
    const original = newModule({ id: 'old', code: 'IS1108', sem: 'Y2S2', exchange: true, winter: true, grading: 'CSU', hostCourse: 'Media Studies' });
    p.modules = [original];
    saved.plan = p;
    render(<CoursePicker plan={p} semesters={buildSemesters(2025, 4)} facts={() => undefined} open onOpenChange={() => {}} initialSem="Y2S2" replacing={original} />);
    expect(screen.getByText('Its university mappings are cleared.')).toBeTruthy();
    await choose('MNO1706X');
    await confirmCountsTowards('MNO1706X', 'Cross-disciplinary courses', 'Replace with');
    await waitFor(() => expect(p.modules[0]?.code).toBe('MNO1706X'));
    expect(p.modules).toMatchObject([{ sem: 'Y2S2', exchange: true, winter: true }]);
    expect(p.exchangeSems).toEqual([]);
  });

  it('fills the open space when the course replaced was failed, even in the same requirement', async () => {
    const p = makePlan();
    const original = newModule({ id: 'old', code: 'IS1108', sem: 'Y1S1', category: 'CD', grade: 'F', final: true });
    p.modules = [original];
    p.slots = [{ id: 'cd', sem: 'Y2S2', units: 4, category: 'CD', programme: 'Primary degree', label: 'Pick', detail: '', kind: 'elective', codes: [] }];
    saved.plan = p;
    render(<CoursePicker plan={p} semesters={buildSemesters(2025, 4)} facts={() => undefined} open onOpenChange={() => {}} initialSem="Y1S1" replacing={original} />);
    await choose('MNO1706X');
    await confirmCountsTowards('MNO1706X', 'Cross-disciplinary courses', 'Replace with');
    await waitFor(() => expect(p.modules[0]?.code).toBe('MNO1706X'));
    expect(p.slots).toEqual([]);
  });

  it('moves an existing graded course between semesters without duplicating or resetting it', async () => {
    const p = makePlan();
    const m = newModule({ id: 'm', code: 'MNO1706X', sem: 'Y3S2', grade: 'A-', final: true, su: true });
    p.modules = [m];
    picker(p);
    await choose('MNO1706X');
    fireEvent.click(await screen.findByRole('button', { name: 'Move to Y2 Sem 2' }));
    await waitFor(() => expect(p.modules).toMatchObject([{ id: 'm', sem: 'Y2S2', grade: 'A-', final: true, su: true }]));
    expect(p.modules).toHaveLength(1);
  });
});

it('replaces with an existing course in the same semester while retaining its record', async () => {
  const p = makePlan();
  const old = newModule({ id: 'old', code: 'IS1108', sem: 'Y2S2', grade: 'B', final: true });
  const keep = newModule({ id: 'keep', code: 'MNO1706X', sem: 'Y2S2', grade: 'A', final: true });
  p.modules = [old, keep];
  saved.plan = p;
  render(<CoursePicker plan={p} semesters={buildSemesters(2025, 4)} facts={() => undefined} open onOpenChange={() => {}} initialSem="Y2S2" replacing={old} />);
  await choose('MNO1706X');
  fireEvent.click(await screen.findByRole('button', { name: 'Replace with MNO1706X' }));
  await waitFor(() => expect(p.modules).toHaveLength(1));
  expect(p.modules[0]).toMatchObject({ id: 'keep', sem: 'Y2S2', grade: 'A', final: true });
});
