import { buildSemesters, emptyPlan, newModule } from '@plannerpromax/domain';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CoursePicker } from './course-picker';

vi.mock('@/lib/nusmods', async (original) => ({
  ...(await original<object>()),
  getModuleList: async () => ({
    value: ['LTX1000 Lift design', 'COM1101 Writing', 'COM1102 Speaking', 'COM1103 Reading', 'COM1104 Listening', 'COM1105 Debating', 'COM2101 Rhetoric'].map((m) => ({
      moduleCode: m.split(' ')[0],
      title: m.slice(m.indexOf(' ') + 1),
      semesters: [1, 2],
    })),
  }),
  getVenueList: async () => ({ value: ['LT17', 'COM1-0204'] }),
}));

afterEach(cleanup);

it('finds courses and venues in one list, with the better match first', async () => {
  const onVenue = vi.fn();
  const plan = emptyPlan({ id: 'test', name: 'Test', matricYear: 2025, currentSem: 'Y2S2' });
  render(<CoursePicker plan={plan} semesters={buildSemesters(2025, 4)} facts={() => undefined} open onOpenChange={() => {}} onVenue={onVenue} />);
  const type = (value: string) => fireEvent.change(screen.getByRole('textbox', { name: 'Search courses and venues' }), { target: { value } });
  const rows = () =>
    within(screen.getByRole('list', { name: 'Results' }))
      .getAllByRole('button')
      .map((b) => b.querySelector('b')!.textContent);

  // Nothing to switch between, and no semester to choose until a course is opened.
  expect(screen.queryByRole('radio', { name: 'Venues' })).toBeNull();
  expect(screen.queryByRole('button', { name: /Add to/ })).toBeNull();

  // A code that starts courses too: those lead, and rooms still show without scrolling past them all.
  type('com1');
  await screen.findAllByText('Venue', undefined, { timeout: 5000 });
  await screen.findByText('COM1105');
  expect(rows()[0]).toBe('COM1101');
  expect(rows()[4]).toMatch(/^COM1-/);

  // Only a room starts with this.
  type('lt17');
  expect(rows()[0]).toBe('LT17');
  fireEvent.click(screen.getByText('LT17'));
  expect(onVenue).toHaveBeenCalledWith('LT17', 'Y2S2');
});

it('opens a course with its reviews and prerequisites, then lets the student choose the semester', async () => {
  const plan = emptyPlan({ id: 'test', name: 'Test', matricYear: 2025, currentSem: 'Y2S2' });
  plan.modules.push(newModule({ id: 'a', code: 'COM1102', sem: 'Y2S2' }));
  const onAdd = vi.fn();
  const facts = (code: string) => (code === 'COM2101' ? { prereqTree: { or: ['COM1102', 'COM1103'] } } : undefined);
  render(<CoursePicker plan={plan} semesters={buildSemesters(2025, 4)} facts={facts} open onOpenChange={() => {}} onVenue={() => {}} onAdd={onAdd} />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Search courses and venues' }), { target: { value: 'COM2101' } });
  const row = (await screen.findByText('COM2101')).closest('button')!;
  expect(
    within(row.parentElement!)
      .getByRole('link', { name: /Reviews/ })
      .getAttribute('href'),
  ).toBe('https://nusmods.com/courses/COM2101#reviews');
  fireEvent.click(row);

  expect(screen.getByRole('link', { name: /Reviews for COM2101/ })).toBeTruthy();
  const tree = within(screen.getByRole('group', { name: 'What COM2101 needs' }));
  // Every course in the tree offers its own page and reviews, in the plan or not.
  fireEvent.click(tree.getByRole('button', { name: 'COM1103' }));
  expect((await screen.findByRole('link', { name: /Reviews for COM1103/ })).getAttribute('href')).toBe('https://nusmods.com/courses/COM1103#reviews');
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  // Too early this semester; choosing a later one clears it.
  expect(screen.getByRole('button', { name: 'Add anyway' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /^Add to Y2 Sem 2/ }));
  fireEvent.click(screen.getByRole('radio', { name: /Y3 Sem 1/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Add COM2101' }));
  await vi.waitFor(() => expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ code: 'COM2101', sem: 'Y3S1' })));
});
