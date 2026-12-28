import { buildSemesters, emptyPlan, newModule, type CourseFacts } from '@plannerpromax/domain';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CoursePicker } from './course-picker';

vi.mock('@/lib/nusmods', async (original) => ({
  ...(await original<object>()),
  getModuleList: async () => ({ value: [{ moduleCode: 'XX2040', title: 'Structures', semesters: [1, 2] }] }),
}));

afterEach(cleanup);

it('shows one short line for prerequisites, and draws them when it is opened', async () => {
  const facts: Record<string, CourseFacts> = { XX2040: { prereqTree: { and: ['XX1000', { or: ['XX1010', 'XX1020', 'XX1030'] }] } } };
  const plan = {
    ...emptyPlan({ id: 'test', name: 'Test', matricYear: 2025, currentSem: 'Y1S2' }),
    modules: [newModule({ id: 'a', code: 'XX1000', sem: 'Y1S1' }), newModule({ id: 'b', code: 'XX1010', sem: 'Y2S1' })],
  };
  render(<CoursePicker plan={plan} semesters={buildSemesters(2025, 4)} facts={(c) => facts[c]} open onOpenChange={() => {}} />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Search courses' }), { target: { value: 'XX2040' } });
  const line = await screen.findByRole('button', { name: 'Take 1 of 3 courses first.' });
  expect(screen.queryByRole('group', { name: 'What XX2040 needs' })).toBeNull();

  fireEvent.click(line);
  const tree = within(screen.getByRole('group', { name: 'What XX2040 needs' }));
  expect(tree.getByText('XX1000').querySelector('[aria-label="Done"]')).toBeTruthy();
  expect(tree.getByText('too late, in Y2 Sem 1')).toBeTruthy();
  expect(tree.getByText('XX1030')).toBeTruthy();
});
