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
  it('moves a course to another past semester, asks about unchecked years and keeps the rest as guesses', async () => {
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

    // IS1108 is assumed in its usual semester; move it to the special term.
    expect((await screen.findByRole('checkbox', { name: 'Took IS1108' })).getAttribute('aria-checked')).toBe('true');
    const from = screen.getByRole('checkbox', { name: 'Took IS1108' }).closest('section')!.id.replace('history-', '');
    fireEvent.click(screen.getByRole('button', { name: /^Move IS1108/ }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Y1 ST' }));
    await waitFor(() => expect(within(section('Y1ST')!).getByText('IS1108')).toBeTruthy());
    // moved, so no longer a guess: still listed and ticked
    expect(screen.getByRole('checkbox', { name: 'Took IS1108' }).getAttribute('aria-checked')).toBe('true');
    expect(within(section(from)!).queryByText('IS1108')).toBeNull();
    expect(screen.getByRole('status').textContent).toMatch(/Moved IS1108 to Y1 Special term/);
    // the semester it left counts as checked
    expect(within(section(from)!).queryByRole('button', { name: /looks right/ })).toBeNull();

    // Y2 still holds only guesses: Next asks first.
    next();
    expect(await screen.findByText('Some semesters are still our guesses.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Review all years now' }));
    expect(document.activeElement?.textContent).toMatch(/Looks right/);
    // One tap confirms a semester.
    const confirmed = (document.activeElement as HTMLElement).closest('section')!.id.replace('history-', '');
    fireEvent.click(document.activeElement as HTMLElement);
    expect(within(section(confirmed)!).getByText('Checked')).toBeTruthy();

    next();
    fireEvent.click(await screen.findByRole('button', { name: 'I’ll do it later' }));
    expect(await screen.findByRole('heading', { name: 'Your plan' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Create my plan' }));

    // The plan keeps unchecked guesses marked, and only those.
    await waitFor(async () => expect(await db.plans.count()).toBe(1), { timeout: 10_000 });
    const plan = (await db.plans.toArray())[0]!;
    const is1108 = plan.modules.find((m) => m.code === 'IS1108')!;
    expect(is1108.sem).toBe('Y1ST');
    expect(is1108.assumed).toBeUndefined();
    const guessed = plan.modules.filter((m) => m.assumed);
    expect(guessed.length).toBeGreaterThan(0);
    expect(guessed.every((m) => ![from, 'Y1ST', confirmed].includes(m.sem))).toBe(true);

    // The tour opens once, right after setup.
    expect(await screen.findByRole('dialog', { name: 'Home' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await db.meta.get('tourDoneAt')).toBeTruthy();
  }, 30_000);
});
