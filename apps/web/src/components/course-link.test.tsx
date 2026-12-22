import { buildSemesters, emptyPlan, newModule } from '@plannerpromax/domain';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PlanContext } from '@/lib/plan-context';
import { CourseLink } from './course-link';

afterEach(cleanup);

const semesters = buildSemesters(2025);
const plan = emptyPlan({
  id: 'p',
  name: 'P',
  matricYear: 2025,
  currentSem: 'Y1S1',
  modules: [newModule({ id: 'a', code: 'CS2030', sem: 'Y1S1' }), newModule({ id: 'b', code: 'Host course', sem: 'Y1S1' })],
});

async function show(code: string) {
  const rootRoute = createRootRoute({
    component: () => (
      <PlanContext.Provider value={{ plan, semesters }}>
        <input aria-label="Other field" />
        <CourseLink code={code} />
      </PlanContext.Provider>
    ),
  });
  render(<RouterProvider router={createRouter({ routeTree: rootRoute, history: createMemoryHistory() })} />);
  await screen.findByText(code);
}
const code = () => screen.getByRole('button', { name: 'CS2030' });
const mouse = { pointerType: 'mouse' };
const nusmods = () => screen.queryByRole('link', { name: /NUSMods/ });

describe('CourseLink', () => {
  it('opens on hover with both destinations, without taking focus, and closes on leaving', async () => {
    await show('CS2030');
    screen.getByLabelText('Other field').focus();
    fireEvent.pointerEnter(code(), mouse);
    const link = await screen.findByRole('link', { name: /NUSMods/ });
    expect(link.getAttribute('href')).toBe('https://nusmods.com/courses/CS2030');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(screen.getByRole('link', { name: 'Plan' }).getAttribute('href')).toBe('/plan?show=a');
    expect(document.activeElement).toBe(screen.getByLabelText('Other field'));
    // Prompts wait for open dialogs, and this isn't one.
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.pointerLeave(code(), mouse);
    await waitFor(() => expect(nusmods()).toBeNull());
  });

  it('stays open when a hovered code is clicked with the mouse', async () => {
    await show('CS2030');
    fireEvent.pointerEnter(code(), mouse);
    await screen.findByRole('link', { name: /NUSMods/ });
    fireEvent.pointerDown(code(), mouse);
    fireEvent.click(code());
    expect(nusmods()).toBeTruthy();
  });

  it('opens and closes by tap', async () => {
    await show('CS2030');
    const tap = () => {
      fireEvent.pointerDown(code(), { pointerType: 'touch' });
      fireEvent.click(code());
    };
    tap();
    expect(nusmods()).toBeTruthy();
    tap();
    await waitFor(() => expect(nusmods()).toBeNull());
  });

  it('moves focus to the buttons from the keyboard, and back on Escape', async () => {
    await show('CS2030');
    code().focus();
    fireEvent.click(code());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Plan' })));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(document.activeElement).toBe(code()));
  });

  it('links straight to the plan when NUSMods has no page for the code, and is plain text outside the plan', async () => {
    await show('Host course');
    expect(screen.getByRole('link', { name: 'Host course' }).getAttribute('href')).toBe('/plan?show=b');
    cleanup();
    await show('ST2334');
    expect(screen.queryByRole('button')).toBeNull();
  });
});
