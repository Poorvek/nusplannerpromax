import { buildSemesters, emptyPlan, newModule } from '@plannerpromax/domain';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { BackgroundPicker, MenuSettings } from '@/features/settings/personalise';
import { desktopNav, dockMode, dockLock, position, wallpaper } from '@/lib/appearance';
import { finishTour, openTour } from '@/features/tour/tour-store';
import { PlanContext } from '@/lib/plan-context';
import { Dock, nearestEdge } from './dock';
import { dockPages } from './navigation';

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, activeOptions: _, ...props }: ComponentProps<'a'> & { to: string; activeOptions: unknown }) => <a href={to} {...props} />,
  useRouterState: () => '/',
}));
vi.mock('@/lib/curriculum', () => ({ useCurriculum: () => ({ status: 'loading' }) }));

const Personalise = () => <><BackgroundPicker /><MenuSettings /></>;
let wide = true;
let touch = false;
beforeEach(() => {
  wide = true;
  touch = false;
  desktopNav.set('dock');
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(hover: none)' ? touch : wide, addEventListener() {}, removeEventListener() {} }));
});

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
  vi.unstubAllGlobals();
  localStorage.clear();
});

it.each(dockPages)('waits one second before showing $label, and Escape dismisses it', (page) => {
  vi.useFakeTimers();
  render(<Example />);
  const link = screen.getByRole('link', { name: page.label });
  fireEvent.pointerOver(link, { pointerType: 'mouse' });
  act(() => vi.advanceTimersByTime(999));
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

it('shows no preview on touch screens, even when a tap claims to be a mouse', () => {
  vi.useFakeTimers();
  touch = true;
  render(<Example />);
  fireEvent.pointerOver(screen.getByRole('link', { name: 'Home' }), { pointerType: 'mouse' });
  act(() => vi.advanceTimersByTime(3001));
  expect(screen.queryByRole('tooltip')).toBeNull();
});

it('snaps to the closest of the four supported edges', () => {
  expect(nearestEdge(195, 1, 390, 840)).toBe('top');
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

it.each(['left', 'right', 'bottom', 'top'] as const)('auto-hides after 3 seconds and reveals at the %s edge', (edge) => {
  vi.useFakeTimers();
  position.set(edge);
  render(<Example />);
  const sleeping = () => screen.getByRole('navigation').getAttribute('data-asleep');
  act(() => vi.advanceTimersByTime(2999));
  expect(sleeping()).toBe('false');
  act(() => vi.advanceTimersByTime(1));
  expect(sleeping()).toBe('true');
  fireEvent.pointerMove(window, { pointerType: 'mouse', clientX: 200, clientY: 200 });
  expect(sleeping()).toBe('true');
  fireEvent.pointerMove(window, {
    pointerType: 'mouse', clientX: edge === 'left' ? 1 : edge === 'right' ? innerWidth - 1 : 200,
    clientY: edge === 'top' ? 1 : edge === 'bottom' ? innerHeight - 1 : 200,
  });
  expect(sleeping()).toBe('false');
  act(() => vi.advanceTimersByTime(3000));
  fireEvent.click(screen.getByRole('button', { name: 'Show dock' }));
  expect(sleeping()).toBe('false');
});

it('keeps previews open until the mouse leaves and pauses for keyboard navigation', () => {
  vi.useFakeTimers();
  render(<Example />);
  const nav = screen.getByRole('navigation');
  fireEvent.pointerOver(nav, { pointerType: 'mouse' });
  act(() => vi.advanceTimersByTime(6000));
  expect(nav.getAttribute('data-asleep')).toBe('false');
  fireEvent.pointerOut(nav, { pointerType: 'mouse' });
  act(() => vi.advanceTimersByTime(3000));
  expect(nav.getAttribute('data-asleep')).toBe('true');
  fireEvent.keyDown(nav, { key: 'Tab' });
  act(() => vi.advanceTimersByTime(6000));
  expect(nav.getAttribute('data-asleep')).toBe('false');
});

it('persists always visible and blocks both drag and grip changes while locked', () => {
  vi.useFakeTimers();
  render(<><Example /><Personalise /></>);
  fireEvent.click(screen.getByRole('button', { name: 'Always visible' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Lock dock position' }));
  cleanup();
  render(<><Example /><Personalise /></>);
  act(() => vi.advanceTimersByTime(9000));
  const nav = screen.getByRole('navigation');
  expect(nav.getAttribute('data-asleep')).toBe('false');
  expect(screen.queryByRole('button', { name: /Move dock/ })).toBeNull();
  const pointer = { pointerId: 4, isPrimary: true, button: 0, pointerType: 'touch' };
  fireEvent.pointerDown(nav, { ...pointer, clientX: 400, clientY: 740 });
  fireEvent.pointerMove(nav, { ...pointer, clientX: 10, clientY: 300 });
  fireEvent.pointerUp(nav, { ...pointer, clientX: 10, clientY: 300 });
  expect(nav.getAttribute('data-edge')).toBe('bottom');
  act(() => { dockLock.set('free'); dockMode.set('auto'); });
  expect(screen.getByRole('button', { name: /Move dock/ })).toBeTruthy();
});

it('stays on screen without a grip on phones, whatever the computer settings are', () => {
  vi.useFakeTimers();
  wide = false;
  render(<Example />);
  act(() => vi.advanceTimersByTime(9000));
  expect(screen.getByRole('navigation').getAttribute('data-asleep')).toBe('false');
  expect(screen.queryByRole('button', { name: /Move dock/ })).toBeNull();
  expect(screen.getAllByRole('link').at(-1)!.getAttribute('href')).toBe('/settings');
});

it('stays awake while the guided tour points at it', () => {
  vi.useFakeTimers();
  render(<Example />);
  act(() => openTour());
  act(() => vi.advanceTimersByTime(9000));
  expect(screen.getByRole('navigation').getAttribute('data-asleep')).toBe('false');
  act(() => void finishTour());
  act(() => vi.advanceTimersByTime(3000));
  expect(screen.getByRole('navigation').getAttribute('data-asleep')).toBe('true');
});

it('starts on Plain with the sidebar, and shows dock options only for the dock', () => {
  localStorage.clear();
  render(<Personalise />);
  expect(screen.getByRole('button', { name: 'Plain', pressed: true })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Sidebar', pressed: true })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Auto-hide' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Dock' }));
  expect(screen.getByRole('button', { name: 'Auto-hide' })).toBeTruthy();
});

it('shrinks to icons on phones while scrolling down, and comes back on the way up', () => {
  wide = false;
  vi.stubGlobal('innerHeight', 800);
  vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(2000);
  render(<Example />);
  const dock = screen.getByRole('navigation', { name: 'Main' });
  const scrollTo = (y: number) => {
    vi.stubGlobal('scrollY', y);
    fireEvent.scroll(window);
    return dock.dataset.small;
  };
  expect(scrollTo(300)).toBe('true');
  // The bounce at the end of an iPhone page is not scrolling up.
  scrollTo(1200);
  scrollTo(1260);
  expect(scrollTo(1200)).toBe('true');
  expect(scrollTo(1100)).toBe('false');
  expect(scrollTo(1150)).toBe('true');
  expect(scrollTo(0)).toBe('false');
  expect(screen.getByRole('link', { name: 'Home' })).toBeTruthy();
  vi.restoreAllMocks();
});

it('opens the tab a finger slides to on phones, and nothing when the slide is interrupted', () => {
  wide = false;
  render(<Example />);
  const nav = screen.getByRole('navigation');
  nav.setPointerCapture = vi.fn();
  const links = screen.getAllByRole('link');
  links.forEach((link, i) => {
    Object.defineProperties(link, { offsetLeft: { value: i * 60 }, offsetWidth: { value: 60 }, offsetHeight: { value: 50 } });
  });
  const opened: string[] = [];
  nav.addEventListener('click', (e) => {
    e.preventDefault();
    opened.push((e.target as Element).closest('a')!.getAttribute('href')!);
  });
  const pointer = { pointerId: 7, isPrimary: true, button: 0, pointerType: 'touch' };
  fireEvent.pointerDown(links[0]!, { ...pointer, clientX: 30, clientY: 25 });
  expect(nav.dataset.gliding).toBe('true');
  // The bubble's own icons are not extra links.
  expect(screen.getAllByRole('link')).toHaveLength(dockPages.length);
  fireEvent.pointerMove(links[0]!, { ...pointer, clientX: 260, clientY: 25 });
  fireEvent.pointerUp(nav, { ...pointer, clientX: 260, clientY: 25 });
  // The browser's own click after a slide is ignored.
  fireEvent.click(links[0]!, { detail: 1 });
  expect(opened).toEqual(['/explore']);
  fireEvent.pointerDown(links[0]!, { ...pointer, clientX: 30, clientY: 25 });
  fireEvent.pointerMove(links[0]!, { ...pointer, clientX: 200, clientY: 25 });
  fireEvent.pointerCancel(nav, pointer);
  fireEvent.pointerUp(nav, { ...pointer, clientX: 200, clientY: 25 });
  expect(opened).toEqual(['/explore']);
  // A tap opens its tab once, whether or not the browser also sends a click.
  fireEvent.pointerDown(links[1]!, { ...pointer, clientX: 90, clientY: 25 });
  fireEvent.pointerUp(links[1]!, { ...pointer, clientX: 90, clientY: 25 });
  fireEvent.click(links[1]!, { detail: 1 });
  expect(opened).toEqual(['/explore', '/plan']);
});
