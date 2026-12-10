import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { routeTree } from './routeTree.gen';

function renderApp(path = '/') {
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [path] }) });
  return { router, ...render(<RouterProvider router={router} />) };
}

const next = () => fireEvent.click(screen.getByRole('button', { name: /^(Next|Continue)/ }));

describe('app', () => {
  it('sets up a BAIS plan with a minor and exchange, then lands on a generated plan board', async () => {
    renderApp('/');
    fireEvent.click(await screen.findByRole('radio', { name: 'AY2025/26' }, { timeout: 10_000 }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Faculty or school' }), { target: { value: 'computing' } });
    fireEvent.click(screen.getByRole('button', { name: /^School of Computing/ }));
    fireEvent.change(await screen.findByRole('combobox', { name: 'Degree or major' }), { target: { value: 'artificial intelligence systems' } });
    fireEvent.click(screen.getByRole('button', { name: /Business Artificial Intelligence Systems/ }));
    expect(await screen.findByText(/Published requirements for AY2025\/26/)).toBeTruthy();
    next();

    fireEvent.change(await screen.findByLabelText('Search minors'), { target: { value: 'entrepreneurship' } });
    fireEvent.click(screen.getByRole('button', { name: /^Entrepreneurship/ }));
    next();

    fireEvent.click(await screen.findByRole('radio', { name: /^Y2 Sem 1/ }));
    next();

    fireEvent.click(await screen.findByRole('button', { name: 'Y3 Sem 2' }));
    next();

    // Past courses are suggested, not ticked; one tap ticks them all.
    expect((await screen.findByRole('checkbox', { name: 'Took IS1108' })).getAttribute('aria-checked')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Took them all' }));
    expect(screen.getByRole('checkbox', { name: 'Took IS1108' }).getAttribute('aria-checked')).toBe('true');
    next();

    expect(await screen.findByRole('heading', { name: 'Your plan' })).toBeTruthy();
    // Move a course in the preview: it is pinned as the student's own pick.
    fireEvent.click(screen.getByRole('button', { name: /^Move IS2109/ }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Y4 S1' }));
    expect(await screen.findByText('Your pick')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Create my plan' }));

    expect(await screen.findByRole('heading', { name: /short of your degree|of courses to pick|Every unit is planned/ }, { timeout: 10_000 })).toBeTruthy();
    // Desktop sidebar and phone tab bar both render; CSS decides which one shows.
    expect(screen.getAllByRole('navigation', { name: 'Main' })).toHaveLength(2);
    expect(screen.getAllByRole('link', { name: 'Home' }).length).toBeGreaterThan(0);
    // The timetable lives on Home, not on the plan board.
    expect(screen.getByRole('radiogroup', { name: 'Timetable semester' })).toBeTruthy();

    fireEvent.click(screen.getAllByRole('link', { name: 'Plan' })[0]!);
    expect(await screen.findByRole('heading', { name: 'Semester board' })).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText('IS2109').length).toBeGreaterThan(0));
    expect(screen.queryByRole('button', { name: 'Timetable' })).toBeNull();
  }, 30_000);
});
