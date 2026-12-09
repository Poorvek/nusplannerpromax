import { buildSemesters, emptyPlan, newModule, type Plan, type Slot } from '@plannerpromax/domain';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../../../../packages/curriculum/test/load';
import { CoursePicker } from './course-picker';
import { GroupList } from '../requirements/requirements-view';
import { ModuleSheet } from './module-sheet';

const data = loadConfig();
vi.mock('@/lib/curriculum', () => ({ useCurriculum: () => ({ status: 'ready', data }) }));
vi.mock('@/lib/nusmods', () => ({
  getModuleList: async () => ({ value: [
    { moduleCode: 'GEN2062X', title: 'Community Activities for Seniors', semesters: [1, 2] },
    { moduleCode: 'MNO1706X', title: 'Organisational Behaviour', semesters: [1, 2] },
  ] }),
  getModule: async () => { throw new Error('offline test'); },
}));
const saved = vi.hoisted(() => ({ plan: null as Plan | null }));
vi.mock('@/lib/plans', () => ({ plans: { update: async (_id: string, _reason: string, edit: (draft: Plan) => void) => { await Promise.resolve(); edit(saved.plan!); } } }));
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

describe('course category controls', () => {
  it('saves GEN2062X in Y2S2 under Communities & Engagement', async () => {
    const p = makePlan(); picker(p);
    await choose('GEN2062X');
    await waitFor(() => expect(p.modules[0]).toMatchObject({ code: 'GEN2062X', sem: 'Y2S2', category: 'GE-CN' }));
  });

  it('respects an explicit category selection in setup callbacks', async () => {
    const onAdd = vi.fn(); picker(makePlan(), onAdd);
    fireEvent.change(screen.getByRole('combobox', { name: 'Count towards' }), { target: { value: 'UE' } });
    await choose('GEN2062X');
    await waitFor(() => expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ category: 'UE' })));
  });

  it.each(['Primary degree', 'Minor: Management'])('handles the allocation for a %s slot', async (programme) => {
    const onAdd = vi.fn();
    picker(makePlan(), onAdd, { id: 's', sem: 'Y2S2', units: 4, category: 'UE', programme, label: 'Pick', detail: '', kind: 'elective', codes: [] });
    await choose('MNO1706X');
    await waitFor(() => expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ category: programme === 'Primary degree' ? 'UE' : 'CD' })));
  });

  it('saves manually added MNO1706X as CD', async () => {
    const p = makePlan(); picker(p);
    await choose('MNO1706X');
    await waitFor(() => expect(p.modules[0]?.category).toBe('CD'));
  });

  it('lets an existing UE be corrected and displays its matching minor', async () => {
    const p = makePlan();
    p.combination = { secondDegree: null, secondMajors: [], minors: ['minor-management'], totalUnits: null };
    const m = newModule({ id: 'm', code: 'MNO1706X', category: 'UE', sem: 'Y2S2' });
    p.modules = [m]; saved.plan = p;
    render(<ModuleSheet plan={p} semesters={buildSemesters(2025, 4)} module={m} issues={[]} onClose={() => {}} onMessage={() => {}} />);
    expect(screen.getByText('Minor: Management')).toBeTruthy();
    expect(m.category).toBe('UE');
    fireEvent.click(screen.getByRole('button', { name: /Use suggested category/ }));
    await waitFor(() => expect(m.category).toBe('CD'));
    fireEvent.change(screen.getByRole('combobox', { name: 'Count towards' }), { target: { value: 'GE-CN' } });
    await waitFor(() => expect(m.category).toBe('GE-CN'));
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
