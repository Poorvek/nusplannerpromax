import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { finishTour, openTour } from '@/features/tour/tour-store';
import { db } from '@/lib/db';
import { plans } from '@/lib/plans';
import { routeTree } from '@/routeTree.gen';
import { LATEST_RELEASE, RELEASE_NOTICE_ID } from './releases';

beforeEach(() => {
  // jsdom has no layout or scrolling, but the router scrolls to hash links
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(async () => {
  cleanup();
  await act(() => finishTour());
  await db.plans.clear();
  await db.meta.clear();
  localStorage.clear();
  vi.restoreAllMocks();
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
});

async function show(path = '/settings') {
  if (!(await db.plans.count())) await plans.create({ name: 'Main', matricYear: 2025, currentSem: 'Y1S1', degreeId: 'soc-cs' });
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [path] }) });
  render(<RouterProvider router={router} />);
  await screen.findByRole('heading', { name: path.startsWith('/settings') ? 'Settings and data' : 'Semester board' }, { timeout: 10_000 });
  return router;
}

const notice = () => screen.queryByRole('complementary', { name: 'App update' });

it('announces the latest notes for an existing user and stays dismissed after reopening or switching plans', async () => {
  const router = await show();
  const banner = await screen.findByRole('complementary', { name: 'App update' });
  expect(banner.textContent).toContain(LATEST_RELEASE.version);
  fireEvent.click(within(banner).getByRole('button', { name: 'Dismiss update notification' }));
  await waitFor(() => expect(notice()).toBeNull());
  expect((await db.meta.get('releaseNoticeSeen'))?.value).toBe(RELEASE_NOTICE_ID);

  await act(() => plans.create({ name: 'Another plan', matricYear: 2025, currentSem: 'Y1S1' }));
  await act(() => router.invalidate());
  expect(notice()).toBeNull();
  cleanup();
  await show();
  expect(notice()).toBeNull();
});

it('links directly to What’s new even when Settings is already open, and marks the notes as read', async () => {
  const router = await show();
  fireEvent.click(await screen.findByRole('link', { name: 'See what’s new' }));
  const heading = await screen.findByRole('heading', { name: 'What’s new' });
  expect(router.state.location.hash).toBe('whats-new');
  expect(heading.closest('section, div')?.textContent).toContain(LATEST_RELEASE.changes[0]);
  await waitFor(() => expect(notice()).toBeNull());
  expect((await db.meta.get('releaseNoticeSeen'))?.value).toBe(RELEASE_NOTICE_ID);
});

it('opening Help manually also acknowledges the release', async () => {
  await show();
  await screen.findByRole('complementary', { name: 'App update' });
  fireEvent.click(screen.getByRole('tab', { name: 'Help' }));
  await screen.findByRole('heading', { name: 'What’s new' });
  await waitFor(() => expect(notice()).toBeNull());
});

it.each([
  { ...LATEST_RELEASE, version: '2.1' },
  { ...LATEST_RELEASE, changes: ['Earlier features'] },
])('announces a newer release or revised notes after $version', async (earlier) => {
  await db.meta.put({ key: 'releaseNoticeSeen', value: JSON.stringify(earlier) });
  await show();
  expect(await screen.findByRole('complementary', { name: 'App update' })).toBeTruthy();
});

it('does not announce unchanged notes or interrupt a tour', async () => {
  await db.meta.put({ key: 'releaseNoticeSeen', value: RELEASE_NOTICE_ID });
  await show();
  expect(notice()).toBeNull();
  act(() => openTour());
  await act(() => db.meta.delete('releaseNoticeSeen'));
  expect(notice()).toBeNull();
  await act(() => finishTour());
  expect(await screen.findByRole('complementary', { name: 'App update' })).toBeTruthy();
});

it('announces nothing in a new browser, even when setup ends with a backup or a sync code', async () => {
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ['/settings'] }) });
  render(<RouterProvider router={router} />);
  await screen.findByText('Import a backup', {}, { timeout: 10_000 });
  await waitFor(async () => expect((await db.meta.get('releaseNoticeSeen'))?.value).toBe(RELEASE_NOTICE_ID));
  // Both add a plan without going through the rest of setup.
  await act(() => plans.create({ name: 'Imported', matricYear: 2025, currentSem: 'Y1S1', degreeId: 'soc-cs' }));
  await screen.findByRole('heading', { name: 'Settings and data' }, { timeout: 10_000 });
  expect(notice()).toBeNull();
});

it('opens the release notes from another page and still works after changing Settings tabs', async () => {
  const router = await show('/plan');
  fireEvent.click(await screen.findByRole('link', { name: 'See what’s new' }));
  await screen.findByRole('heading', { name: 'What’s new' });
  fireEvent.click(screen.getByRole('tab', { name: 'Plan' }));
  await waitFor(() => expect(router.state.location.hash).toBe('plan'));
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'What’s new' })).toBeNull());
  await act(() => db.meta.delete('releaseNoticeSeen'));
  fireEvent.click(await screen.findByRole('link', { name: 'See what’s new' }));
  expect(await screen.findByRole('heading', { name: 'What’s new' })).toBeTruthy();
});
