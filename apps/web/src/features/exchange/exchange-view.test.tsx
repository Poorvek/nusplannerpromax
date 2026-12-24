import { newModule, type PlanModule } from '@plannerpromax/domain';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/lib/db';
import { plans } from '@/lib/plans';
import { routeTree } from '@/routeTree.gen';

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await db.plans.clear();
  await db.snapshots.clear();
});

const ex = (o: Pick<PlanModule, 'id' | 'code'> & Partial<PlanModule>) => newModule({ sem: 'Y3S1', exchange: true, grading: 'EXCH', ...o });

async function open(url: string) {
  const created = await plans.create({
    name: 'Test',
    matricYear: 2024,
    currentSem: 'Y2S1',
    exchangeSems: ['Y3S1', 'Y3S2'],
    exchangeHosts: { Y3S1: 'KU Leuven' },
    modules: [
      ex({ id: 'a', code: 'IS3251', units: 4, hostCourse: 'Economics of New Tech', hostCredits: 6, mappingStatus: 'approved' }),
      ex({ id: 'b', code: 'MNO2705', units: 4, hostCourse: 'Strategy Lab', hostCredits: 6, mappingStatus: 'rejected' }),
      ex({ id: 'c', code: 'CS3230', sem: 'Y3S2', hostCourse: 'Algorithms' }),
    ],
  });
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [url] }) });
  render(<RouterProvider router={router} />);
  await screen.findByRole('heading', { name: 'Exchange and internships' }, { timeout: 10_000 });
  return { router, id: created.id };
}

describe('exchange page', () => {
  it('opens on Exchange, keeps the tab in the URL, and goes back', async () => {
    const { router } = await open('/exchange');
    expect(screen.getByRole('tab', { name: /Exchange/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('heading', { name: 'KU Leuven mappings' })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Internships/ }));
    await waitFor(() => expect(router.state.location.search).toEqual({ tab: 'internships' }));
    expect(screen.getByRole('tab', { name: /Internships/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByRole('heading', { name: 'KU Leuven mappings' })).toBeNull();

    router.history.back();
    await screen.findByRole('heading', { name: 'KU Leuven mappings' });
  });

  it('links straight to the Internships tab and to a semester', async () => {
    await open('/exchange?tab=internships');
    expect(screen.getByRole('tab', { name: /Internships/ }).getAttribute('aria-selected')).toBe('true');
    cleanup();
    await db.plans.clear();
    await open('/exchange?sem=Y3S2');
    expect(screen.getByRole('heading', { name: 'Y3 Sem 2' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Algorithms/ })).toBeTruthy();
  });

  it('opens one mapping at a time in place', async () => {
    await open('/exchange');
    const first = screen.getByRole('button', { name: /Economics of New Tech.*IS3251.*Approved/ });
    const second = screen.getByRole('button', { name: /Strategy Lab.*MNO2705.*Rejected/ });
    expect(first.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(first);
    expect(first.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByDisplayValue('Economics of New Tech')).toBeTruthy();

    fireEvent.click(second);
    expect(first.getAttribute('aria-expanded')).toBe('false');
    expect(second.getAttribute('aria-expanded')).toBe('true');
    // Editing in place updates the line's status pill.
    fireEvent.click(within(document.getElementById('map-b')!).getByRole('radio', { name: 'Submitted' }));
    await waitFor(() => expect(screen.getByRole('button', { name: /Strategy Lab.*Submitted/ })).toBeTruthy());
  });

  it('shows the live check and copies the table for the SEP form', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await open('/exchange');
    const check = screen.getByRole('region', { name: 'Check' });
    expect(within(check).getByText('4 / 20u')).toBeTruthy();
    const warnings = within(check).getByRole('list', { name: 'Warnings' });
    expect(within(warnings).getByText('16u short of the usual 20u.')).toBeTruthy();
    expect(within(warnings).getByText('MNO2705 was rejected.')).toBeTruthy();

    fireEvent.click(within(check).getByRole('button', { name: 'Copy for the SEP form' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    expect(writeText.mock.calls[0]![0].split('\n')).toEqual([
      'NUS course\tNUS units\tCounts as\tHost course\tHost credits\tStatus',
      'IS3251\t4\tUE\tEconomics of New Tech\t6 ECTS\tapproved',
      'MNO2705\t4\tUE\tStrategy Lab\t6 ECTS\trejected',
    ]);
    await within(check).findByRole('button', { name: 'Copied' });
  });

  it('keeps a shortlist and maps for the chosen university', async () => {
    const { id } = await open('/exchange');
    const add = screen.getByRole('combobox', { name: 'Add a university' });
    fireEvent.change(add, { target: { value: 'TU Delft' } });
    fireEvent.blur(add);
    const delft = await screen.findByRole('button', { name: /^TU Delft/ });
    expect(delft.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(delft);
    await screen.findByRole('heading', { name: 'TU Delft mappings' });
    const saved = await db.plans.get(id);
    expect(saved?.exchangeHosts.Y3S1).toBe('TU Delft');
    expect(saved?.exchangeShortlist?.Y3S1).toEqual(['KU Leuven', 'TU Delft']);
    expect(screen.getByRole('button', { name: /^KU Leuven/ }).getAttribute('aria-pressed')).toBe('false');
    // KU Leuven's host courses stay with it: the NUS course is still to map here.
    expect(screen.queryByText('Economics of New Tech')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Compare' }));
    const leuven = await screen.findByRole('list', { name: 'Courses at KU Leuven' });
    expect(within(leuven).getByRole('button', { name: /IS3251.*Economics of New Tech · Approved/ })).toBeTruthy();
    expect(within(screen.getByRole('list', { name: 'Courses at TU Delft' })).getAllByText('Not mapped')).toHaveLength(2);

    // Opening a cell goes to that university's mapping.
    fireEvent.click(within(leuven).getByRole('button', { name: /IS3251/ }));
    await screen.findByRole('heading', { name: 'KU Leuven mappings' });
    expect(screen.getByDisplayValue('Economics of New Tech')).toBeTruthy();
  });

  it('switches a rejected mapping to its backup', async () => {
    const { id } = await open('/exchange');
    await plans.update(id, 'backup', (d) => void (d.modules.find((m) => m.id === 'b')!.hostFallback = 'Management Lab'));
    fireEvent.click(await screen.findByRole('button', { name: /Strategy Lab/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Use backup: Management Lab' }));
    await screen.findByRole('button', { name: /Management Lab.*Draft/ });
  });
});
