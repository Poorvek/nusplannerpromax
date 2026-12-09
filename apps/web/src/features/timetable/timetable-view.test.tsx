import { buildSemesters, emptyPlan, newModule } from '@plannerpromax/domain';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LAYOUT_KEY } from './layout';
import { TimetableView } from './timetable-view';

vi.mock('@/lib/nusmods', () => ({
  getModule: async (_year: number, code: string) => ({
    value: {
      acadYear: '2025-2026',
      moduleCode: code,
      title: 'Test course',
      moduleCredit: 4,
      semesterData: [
        {
          semester: 1,
          timetable: [{ classNo: '1', lessonType: 'Lecture', day: 'Monday', startTime: '1000', endTime: '1200', venue: 'LT1', weeks: [1, 2, 3] }],
        },
      ],
    },
  }),
}));

const semesters = buildSemesters(2025);
const plan = emptyPlan({ id: 'p1', name: 'Test', matricYear: 2025, currentSem: 'Y1S1', modules: [newModule({ id: 'm1', code: 'CS1010', sem: 'Y1S1', title: 'Intro', units: 4 })] });

describe('TimetableView layout', () => {
  beforeEach(() => localStorage.clear());
  afterEach(cleanup);

  it('switches between vertical and horizontal and remembers the choice', async () => {
    const { container, unmount } = render(<TimetableView plan={plan} semesters={semesters} />);
    const grid = () => container.querySelector('[data-layout]')!;
    await screen.findByRole('button', { name: /CS1010 Lecture class 1/ });
    expect(grid().getAttribute('data-layout')).toBe('vertical');

    fireEvent.click(screen.getByRole('radio', { name: 'Horizontal timetable' }));
    expect(grid().getAttribute('data-layout')).toBe('horizontal');
    expect(localStorage.getItem(LAYOUT_KEY)).toBe('horizontal');
    expect(screen.getByRole('button', { name: /CS1010 Lecture class 1/ })).toBeTruthy();

    unmount();
    const again = render(<TimetableView plan={plan} semesters={semesters} />);
    await waitFor(() => expect(again.container.querySelector('[data-layout]')!.getAttribute('data-layout')).toBe('horizontal'));

    fireEvent.click(screen.getByRole('radio', { name: 'Vertical timetable' }));
    expect(localStorage.getItem(LAYOUT_KEY)).toBe('vertical');
  });
});
