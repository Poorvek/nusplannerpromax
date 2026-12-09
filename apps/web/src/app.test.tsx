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
    fireEvent.change(await screen.findByLabelText('When did you matriculate?', {}, { timeout: 10_000 }), { target: { value: '2025' } });
    fireEvent.change(screen.getByLabelText('Faculty or school'), { target: { value: 'soc' } });
    fireEvent.change(screen.getByLabelText(/Degree or major/), { target: { value: 'soc-bais' } });
    expect(await screen.findByText(/Published requirements for AY2025\/26/)).toBeTruthy();
    next();

    fireEvent.change(await screen.findByLabelText('Search minors'), { target: { value: 'entrepreneurship' } });
    fireEvent.click(screen.getByRole('button', { name: /^Entrepreneurship/ }));
    next();

    fireEvent.change(await screen.findByLabelText(/Which semester are you in now/), { target: { value: 'Y2S1' } });
    next();

    fireEvent.click(await screen.findByRole('button', { name: 'Y3 Sem 2' }));
    next();

    fireEvent.click(await screen.findByRole('button', { name: /IS1108/ }));
    next();

    expect(await screen.findByRole('heading', { name: 'Your plan' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Create my plan' }));

    expect(await screen.findByRole('heading', { name: /units still to plan|All \d+ units are planned/ }, { timeout: 10_000 })).toBeTruthy();
    // Desktop sidebar and phone tab bar both render; CSS decides which one shows.
    expect(screen.getAllByRole('navigation', { name: 'Main' })).toHaveLength(2);

    fireEvent.click(screen.getAllByRole('link', { name: 'Plan' })[0]!);
    expect(await screen.findByRole('heading', { name: 'Semester board' })).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText('IS2101').length).toBeGreaterThan(0));
  }, 30_000);
});
