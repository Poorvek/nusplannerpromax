// @vitest-environment jsdom
import { buildSemesters } from '@plannerpromax/domain';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { usePlan } from '@/lib/plan-context';
import { openVenue } from './venue-store';
import { VenueSheet } from './venue-sheet';

vi.mock('./venue-map', () => ({ default: () => null }));
vi.mock('@/lib/plan-context', () => ({ usePlan: vi.fn() }));
vi.mock('@/lib/nusmods', () => ({
  getVenueList: async () => ({ value: ['LT17', 'LT18', 'COM1-0204'], acadYear: '2026/2027' }),
  getVenueInfo: async () => ({ value: {}, acadYear: '2026/2027' }),
}));
afterEach(cleanup);

it('searches for another place without closing, and Escape clears the search first', async () => {
  const semesters = buildSemesters(2026, 4);
  vi.mocked(usePlan).mockReturnValue({ semesters } as ReturnType<typeof usePlan>);
  render(<VenueSheet />);
  act(() => openVenue({ code: 'LT17', sem: semesters[0]!.id }));
  expect(await screen.findByRole('heading', { name: 'LT17' })).toBeTruthy();
  const search = screen.getByRole('textbox', { name: 'Search another place' });
  // A focused field would open a phone's keyboard over the map.
  expect(document.activeElement).not.toBe(search);

  fireEvent.change(search, { target: { value: 'lt 18' } });
  await screen.findByRole('button', { name: /LT18/ });
  expect(screen.queryByRole('heading', { name: 'LT17' })).toBeNull();
  fireEvent.keyDown(search, { key: 'Escape' });
  expect(await screen.findByRole('heading', { name: 'LT17' })).toBeTruthy();

  fireEvent.change(search, { target: { value: 'com1 0204' } });
  await screen.findByRole('button', { name: /COM1-0204/ });
  fireEvent.submit(search.closest('form')!);
  expect(await screen.findByRole('heading', { name: 'COM1-0204' })).toBeTruthy();
  expect((search as HTMLInputElement).value).toBe('');

  fireEvent.keyDown(search, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});
