import { buildSemesters, emptyPlan, type Plan } from '@plannerpromax/domain';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SpreadsheetImport } from './spreadsheet-import';

const plan = emptyPlan({ id: 'p', name: 'P', matricYear: 2025, currentSem: 'Y3S1' });
vi.mock('@/lib/curriculum', () => ({ useCurriculum: () => ({ status: 'loading' }) }));
vi.mock('@/lib/plan-context', () => ({ usePlan: () => ({ plan, semesters: buildSemesters(2025, 4) }) }));
vi.mock('@/lib/plans', () => ({ plans: { update: async (_id: string, _reason: string, edit: (d: Plan) => void) => edit(plan) } }));
afterEach(cleanup);

it.each([
  ['the failed attempt first', 'MA1521,Y1S1,F\nMA1521,Y2S1,B'],
  ['the later attempt first', 'MA1521,Y2S1,B\nMA1521,Y1S1,F'],
])('keeps both attempts at a course taken again, %s', async (_name, rows) => {
  plan.modules = [];
  const done = vi.fn();
  render(<SpreadsheetImport onMessage={done} />);
  // Importing the same sheet twice changes nothing more.
  for (const times of [1, 2]) {
    fireEvent.change(screen.getByRole('textbox'), { target: { value: `Code,Semester,Grade\n${rows}` } });
    fireEvent.click(screen.getByRole('button', { name: /^(Apply|Add|Import)/ }));
    await waitFor(() => expect(done).toHaveBeenCalledTimes(times));
    expect(plan.modules.map((m) => `${m.sem} ${m.grade}`).sort()).toEqual(['Y1S1 F', 'Y2S1 B']);
  }
});
