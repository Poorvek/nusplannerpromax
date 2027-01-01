import { resolveDegree } from '@plannerpromax/curriculum';
import { buildSemesters, emptyPlan, newModule } from '@plannerpromax/domain';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { db } from '@/lib/db';
import { plans } from '@/lib/plans';
import { PlanContext } from '@/lib/plan-context';
import { loadConfig } from '../../../../../packages/curriculum/test/load';
import { MajorBaskets, majorBaskets } from '../requirements/major-baskets';
import { CourseActions } from './course-actions';
import { CoursePicker } from './course-picker';

const data = loadConfig();
const getList = vi.hoisted(() => vi.fn());
vi.mock('@/lib/curriculum', () => ({ useCurriculum: () => ({ status: 'ready', data }), loadedCurriculum: () => data }));
vi.mock('@/lib/nusmods', () => ({ getModuleList: getList, getModule: async () => { throw new Error('offline'); } }));

const semesters = buildSemesters(2025, 4);
const course = newModule({ id: 'a', sem: 'Y3S1', category: 'CORE', units: 4, code: 'LSM3252' });
const init = { name: 'BES', degreeId: 'fos-bes', matricYear: 2025, currentSem: 'Y2S2', modules: [course] };
afterEach(async () => {
  cleanup();
  await db.plans.clear();
  await db.snapshots.clear();
});

it('shows early BES credit and offers matching courses without counting failures or UE', () => {
  const degree = resolveDegree(data, 'fos-bes', 2025)!;
  const plan = emptyPlan({ id: 'test', ...init });
  plan.modules = [...plan.modules, { ...course, id: 'b', code: 'LSM3254', category: 'UE' }, { ...course, id: 'c', code: 'LSM3255', final: true, grade: 'F' }];
  const row = majorBaskets(degree, plan, semesters).find((b) => b.rule.name.startsWith('LSM32'))!;
  expect([row.done, row.total, row.rule.minUnits]).toEqual([0, 4, 8]);
  const choose = vi.fn();
  render(<MajorBaskets degree={degree} plan={plan} semesters={semesters} choose={choose} />);
  fireEvent.click(screen.getByRole('button', { name: /Choose courses for LSM32/ }));
  expect(choose.mock.calls[0]![1]).toContain('LSM3254');
  expect(choose.mock.calls[0]![1]).not.toContain('GE4220');
});

it('keeps the search focused through a delayed failure and finds bundled courses', async () => {
  const pending = Promise.withResolvers<never>();
  getList.mockReturnValue(pending.promise);
  render(<CoursePicker plan={emptyPlan({ id: 'test', ...init })} semesters={semesters} facts={() => undefined} open onOpenChange={() => {}} />);
  const input = screen.getByRole('textbox', { name: 'Search courses' });
  input.focus();
  fireEvent.change(input, { target: { value: 'ENV3101' } });
  expect(screen.getByText('Loading courses')).toBeTruthy();
  expect(screen.queryByText(/Nothing matches/)).toBeNull();
  pending.reject(new Error('offline'));
  expect(await screen.findByRole('button', { name: /ENV3101/ })).toBeTruthy();
  expect(document.activeElement).toBe(input);
  expect((input as HTMLInputElement).value).toBe('ENV3101');
});

it('hides without dropping credits, moves and undoes, opens replacement, and confirms removal', async () => {
  const plan = await plans.create(init);
  const replace = vi.fn();
  render(<PlanContext.Provider value={{ plan, semesters }}><CourseActions course={course} onReplace={replace} /></PlanContext.Provider>);
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const open = () => click('Actions for LSM3252');
  const read = async () => (await db.plans.get(plan.id))!;
  open();
  click('Hide from timetable');
  await waitFor(async () => expect((await read()).timetable.Y3S1?.hidden).toEqual(['LSM3252']));
  expect((await read()).modules[0]?.units).toBe(4);
  open();
  click('Move to semester');
  fireEvent.click(screen.getByRole('radio', { name: /^Y4 Sem 2/ }));
  await waitFor(async () => expect((await read()).modules[0]?.sem).toBe('Y4S2'));
  await plans.undo(plan.id);
  expect((await read()).modules[0]?.sem).toBe('Y3S1');
  open();
  click('Replace course');
  await waitFor(() => expect(replace).toHaveBeenCalledOnce());
  open();
  click(/Remove from plan/);
  expect((await read()).modules).toHaveLength(1);
  click('Remove LSM3252');
  await waitFor(async () => expect((await read()).modules).toHaveLength(0));
});
