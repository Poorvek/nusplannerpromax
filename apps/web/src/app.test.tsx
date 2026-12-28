import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { routeTree } from './routeTree.gen';

function renderApp(path = '/') {
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [path] }) });
  return { router, ...render(<RouterProvider router={router} />) };
}

const next = () => fireEvent.click(screen.getByRole('button', { name: /^(Next|Continue)/ }));

// Close the app, or its unfinished loads update a page that is already gone.
afterEach(cleanup);

describe('app', () => {
  it('sets up a BAIS plan with a minor and exchange, then lands on a generated plan board', async () => {
    renderApp('/');
    fireEvent.click(await screen.findByRole('radio', { name: 'AY2025/26' }, { timeout: 10_000 }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Faculty or school' }), { target: { value: 'computing' } });
    fireEvent.click(screen.getByRole('button', { name: /^School of Computing/ }));
    fireEvent.change(await screen.findByRole('combobox', { name: 'Degree or major' }), { target: { value: 'artificial intelligence systems' } });
    fireEvent.click(screen.getByRole('button', { name: /Business Artificial Intelligence Systems/ }));
    expect(await screen.findByText(/Checked against NUS for AY2025\/26/)).toBeTruthy();
    next();

    fireEvent.change(await screen.findByLabelText('Search minors'), { target: { value: 'entrepreneurship' } });
    fireEvent.click(screen.getByRole('button', { name: /^Entrepreneurship/ }));
    next();

    fireEvent.click(await screen.findByRole('radio', { name: /^Y2 Sem 1/ }));
    next();

    fireEvent.click(within(await screen.findByRole('radiogroup', { name: 'Going on exchange?' })).getByRole('radio', { name: 'Yes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Y3 Sem 2' }));
    next();

    // Past semesters are suggested, not confirmed; one tap confirms them all.
    const groups = await screen.findAllByRole('radiogroup', { name: /^Usual courses in/ });
    expect(screen.getAllByRole('radio', { name: 'I took these', checked: false })).toHaveLength(groups.length);
    fireEvent.click(screen.getByRole('button', { name: 'Took them all' }));
    expect(screen.queryByRole('button', { name: 'Took them all' })).toBeNull();
    expect(screen.getAllByRole('radio', { name: 'I took these', checked: true })).toHaveLength(groups.length);
    // A confirmed semester lists its courses as rows, each with an × to mark it not taken.
    expect(screen.getByRole('button', { name: 'Didn’t take IS1108' })).toBeTruthy();
    // The last step creates the plan; picking electives waits for the board.
    fireEvent.click(screen.getByRole('button', { name: /^Continue/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Create my plan' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Rest of the day and degree' }));
    expect(await screen.findByRole('link', { name: /short of your degree|of courses to pick|Every unit is planned/ }, { timeout: 10_000 })).toBeTruthy();
    // Only the selected navigation is mounted.
    expect(screen.getAllByRole('navigation', { name: 'Main' })).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: 'Home' }).length).toBeGreaterThan(0);
    // The timetable lives on Home, not on the plan board.
    expect(screen.getByRole('radiogroup', { name: 'Timetable semester' })).toBeTruthy();

    fireEvent.click(screen.getAllByRole('link', { name: 'Plan' })[0]!);
    expect(await screen.findByRole('heading', { name: 'Semester board' })).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText('IS2109').length).toBeGreaterThan(0));
    expect(screen.queryByRole('button', { name: 'Timetable' })).toBeNull();
  }, 30_000);
});
