import { buildSemesters, emptyPlan, newModule } from '@plannerpromax/domain';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { Personalise } from '@/features/settings/personalise';
import { position, wallpaper } from '@/lib/appearance';
import { PlanContext } from '@/lib/plan-context';
import { Dock, nearestEdge } from './dock';
import { destinations } from './navigation';

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, activeOptions: _, ...props }: ComponentProps<'a'> & { to: string; activeOptions: unknown }) => <a href={to} {...props} />,
}));
vi.mock('@/lib/curriculum', () => ({ useCurriculum: () => ({ status: 'loading' }) }));

function Example() {
  const edge = position.useValue();
  const plan = emptyPlan({ id: 'test', name: 'BES', matricYear: 2025, currentSem: 'Y2S2',
    modules: [newModule({ id: 'one', sem: 'Y2S2', code: 'ENV2102' })] });
  return <PlanContext.Provider value={{ plan, semesters: buildSemesters(2025, 4) }}>
    <Dock edge={edge} />
  </PlanContext.Provider>;
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

it.each(destinations)('waits three seconds before showing $label, and Escape dismisses it', (page) => {
  vi.useFakeTimers();
  render(<Example />);
  const link = screen.getByRole('link', { name: page.label });
  fireEvent.pointerOver(link, { pointerType: 'mouse' });
  act(() => vi.advanceTimersByTime(2999));
  expect(screen.queryByRole('tooltip')).toBeNull();
  act(() => vi.advanceTimersByTime(1));
  expect(screen.getByRole('tooltip').textContent).toContain(page.label);
  if (page.to === '/plan') expect(screen.getByRole('tooltip').textContent).toContain('ENV2102');
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('tooltip')).toBeNull();
});

it('cancels previews on leave and ignores touch', () => {
  vi.useFakeTimers();
  render(<Example />);
  const home = screen.getByRole('link', { name: 'Home' });
  fireEvent.pointerOver(home, { pointerType: 'mouse' });
  fireEvent.pointerOut(home);
  act(() => vi.advanceTimersByTime(3001));
  expect(screen.queryByRole('tooltip')).toBeNull();
  fireEvent.pointerOver(home, { pointerType: 'touch' });
  act(() => vi.advanceTimersByTime(3001));
  expect(screen.queryByRole('tooltip')).toBeNull();
});

it('snaps to the closest of the three supported edges', () => {
  expect(nearestEdge(18, 300, 390, 840)).toBe('left');
  expect(nearestEdge(380, 300, 390, 840)).toBe('right');
  expect(nearestEdge(192, 810, 390, 840)).toBe('bottom');
});

it('persists the wallpaper and cycles the dock with the grip', () => {
  render(<><Example /><Personalise /></>);
  fireEvent.click(screen.getByRole('button', { name: 'Iris' }));
  fireEvent.click(screen.getByRole('button', { name: /currently bottom/ }));
  expect(screen.getByRole('button', { name: /currently left/ })).toBeTruthy();
  cleanup();
  render(<><Example /><Personalise /></>);
  expect(screen.getByRole('button', { name: /currently left/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Iris' }).getAttribute('aria-pressed')).toBe('true');
  act(() => wallpaper.set('Plain'));
  expect(screen.getByRole('button', { name: 'Plain' }).getAttribute('aria-pressed')).toBe('true');
});

it('moves by dragging without triggering the grip click, and cancels an interrupted drag', () => {
  render(<Example />);
  const nav = screen.getByRole('navigation');
  const grip = screen.getByRole('button', { name: /currently bottom/ });
  nav.setPointerCapture = grip.setPointerCapture = vi.fn();
  const pointer = { pointerId: 4, isPrimary: true, button: 0, pointerType: 'touch' };
  fireEvent.pointerDown(grip, { ...pointer, clientX: 400, clientY: 740 });
  fireEvent.pointerMove(nav, { ...pointer, clientX: 10, clientY: 300 });
  expect(screen.getByText('Drop left')).toBeTruthy();
  fireEvent.pointerCancel(nav, pointer);
  expect(nav.getAttribute('data-edge')).toBe('bottom');
  fireEvent.pointerDown(grip, { ...pointer, clientX: 400, clientY: 740 });
  fireEvent.pointerMove(nav, { ...pointer, clientX: 10, clientY: 300 });
  fireEvent.pointerUp(nav, { ...pointer, clientX: 10, clientY: 300 });
  fireEvent.click(grip, { detail: 1 });
  expect(nav.getAttribute('data-edge')).toBe('left');
});
