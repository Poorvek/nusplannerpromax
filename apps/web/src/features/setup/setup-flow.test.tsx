import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { finishTour } from '@/features/tour/tour-store';
import { Tour } from '@/features/tour/tour';
import { db } from '@/lib/db';
import { SetupWizard } from './setup-wizard';

const next = () => fireEvent.click(screen.getByRole('button', { name: /^(Next|Continue)/ }));
const section = (id: string) => document.getElementById(`history-${id}`) as HTMLElement | null;

afterEach(async () => {
  cleanup();
  await act(() => finishTour());
  await db.meta.delete('tourDoneAt');
});

describe('setup history step', () => {
  it('ticks a suggested past course, moves it, and ticks a whole semester at once', async () => {
    render(
      <>
        <SetupWizard />
        <Tour />
      </>,
    );
    fireEvent.click(await screen.findByRole('radio', { name: 'AY2025/26' }, { timeout: 10_000 }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Faculty or school' }), { target: { value: 'computing' } });
    fireEvent.click(screen.getByRole('button', { name: /^School of Computing/ }));
    fireEvent.change(await screen.findByRole('combobox', { name: 'Degree or major' }), { target: { value: 'artificial intelligence systems' } });
    fireEvent.click(screen.getByRole('button', { name: /Business Artificial Intelligence Systems/ }));
    await screen.findByText(/Published requirements/);
    next();
    await screen.findByLabelText('Search minors');
    next();
    fireEvent.click(await screen.findByRole('radio', { name: /^Y3 Sem 1/ }));
    next();
    await screen.findByRole('heading', { name: 'Exchange and internships' });
    next();

    // Each past semester asks once. "Some are different" opens its list: tick IS1108, then move it to the special term.
    const from = (await screen.findByText('IS1108')).closest('section')!.id.replace('history-', '');
    expect(screen.queryByRole('checkbox', { name: 'Took IS1108' })).toBeNull();
    fireEvent.click(within(section(from)!).getByRole('button', { name: 'Some are different' }));
    expect(screen.getByRole('checkbox', { name: 'Took IS1108' }).getAttribute('aria-checked')).toBe('false');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Took IS1108' }));
    expect(screen.getByRole('checkbox', { name: 'Took IS1108' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: /^Move IS1108/ }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Y1 ST' }));
    await waitFor(() => expect(within(section('Y1ST')!).getByText('IS1108')).toBeTruthy());
    expect(screen.getByRole('status').textContent).toMatch(/Moved IS1108 to Y1 Special term/);

    // Other semesters have nothing ticked: creating the plan asks first, and one tap ticks a whole semester.
    fireEvent.click(screen.getByRole('button', { name: 'Create my plan' }));
    expect(await screen.findByText(/^Nothing ticked in/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tick them now' }));
    expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Took all usual courses in/);
    const ticked = (document.activeElement as HTMLElement).closest('section')!.id.replace('history-', '');
    fireEvent.click(document.activeElement as HTMLElement);
    expect(within(section(ticked)!).queryByRole('checkbox', { checked: false })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Create my plan' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Continue anyway' }));

    // Only what the student ticked counts as taken; nothing is a guess.
    await waitFor(async () => expect(await db.plans.count()).toBe(1), { timeout: 10_000 });
    const plan = (await db.plans.toArray())[0]!;
    expect(plan.modules.find((m) => m.code === 'IS1108')!.sem).toBe('Y1ST');
    expect(plan.modules.some((m) => m.assumed)).toBe(false);
    expect(plan.modules.some((m) => m.sem === ticked && m.final === false)).toBe(true);
    expect(from).not.toBe('Y1ST');

    // The tour opens once, right after setup.
    expect(await screen.findByRole('dialog', { name: 'Home' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await db.meta.get('tourDoneAt')).toBeTruthy();
  }, 30_000);
});
