import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { HomeLayout } from './home-layout';

afterEach(() => { cleanup(); localStorage.clear(); });

function layout(planId = 'first') {
  return render(<HomeLayout planId={planId} expanded summary="Progress and GPA" toggle={() => {}}
    cards={{ safety: <h2>Safety</h2>, dates: null, timetable: <h2>Week</h2>, progress: <h2>Units</h2>, gpa: <h2>Grades</h2>, su: null }} />);
}

it('moves visible cards, remembers the order per plan and restores defaults', () => {
  const headings = () => screen.getAllByRole('heading').map((el) => el.textContent);
  const edit = () => fireEvent.click(screen.getByRole('button', { name: 'Arrange cards' }));
  layout();
  edit();
  const list = within(screen.getByRole('list', { name: 'Home card order' }));
  expect(list.queryByText(/Today|Next steps|S\/U/)).toBeNull();
  fireEvent.click(list.getByRole('button', { name: 'Move Timetable up' }));
  fireEvent.click(list.getByRole('button', { name: 'Move GPA up' }));
  expect(headings()).toEqual(['Week', 'Safety', 'Grades', 'Units']);
  cleanup();
  layout('second');
  expect(headings()).toEqual(['Safety', 'Week', 'Units', 'Grades']);
  cleanup();
  layout();
  expect(headings()).toEqual(['Week', 'Safety', 'Grades', 'Units']);
  edit();
  fireEvent.click(screen.getByRole('button', { name: 'Restore default order' }));
  expect(headings()).toEqual(['Safety', 'Week', 'Units', 'Grades']);
});
