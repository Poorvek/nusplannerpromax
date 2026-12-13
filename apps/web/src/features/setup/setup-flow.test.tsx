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
  it('asks about exchange and internships, then confirms, edits and moves past courses', async () => {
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

    // Exchange and internships start as No; Yes shows their options, No clears them again.
    const exchange = screen.getByRole('radiogroup', { name: 'Going on exchange?' });
    expect(within(exchange).getByRole('radio', { name: 'No' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByRole('button', { name: 'Y3 Sem 2' })).toBeNull();
    fireEvent.click(within(exchange).getByRole('radio', { name: 'Yes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Y3 Sem 2' }));
    expect(screen.getByRole('heading', { name: /Host universities/ })).toBeTruthy();
    fireEvent.click(within(exchange).getByRole('radio', { name: 'Not sure' }));
    expect(screen.queryByRole('heading', { name: /Host universities/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Y3 Sem 2' })).toBeNull();

    const internship = screen.getByRole('radiogroup', { name: 'Doing an internship for credit?' });
    expect(screen.queryByRole('group', { name: 'Add an internship' })).toBeNull();
    fireEvent.click(within(internship).getByRole('radio', { name: 'Yes' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Add an internship' })).getAllByRole('button')[0]!);
    expect(screen.getAllByRole('textbox', { name: 'Name' })).toHaveLength(1);
    fireEvent.click(within(internship).getByRole('radio', { name: 'No' }));
    expect(screen.queryAllByRole('textbox', { name: 'Name' })).toHaveLength(0);
    next();

    // Each past semester asks once. "Some are different" greys out its usual courses: add IS1108 back, then move it to the special term.
    const from = (await screen.findByText('IS1108')).closest('section')!.id.replace('history-', '');
    const usual = (id: string) => within(section(id)!).getByRole('radiogroup', { name: /^Usual courses in/ });
    const checked = (id: string, name: string) => within(usual(id)).getByRole('radio', { name }).getAttribute('aria-checked');
    // "Took these" is highlighted until something is different.
    expect(checked(from, 'Took these')).toBe('true');
    expect(checked(from, 'Some are different')).toBe('false');
    expect(screen.queryByRole('button', { name: 'Add IS1108' })).toBeNull();
    fireEvent.click(within(usual(from)).getByRole('radio', { name: 'Some are different' }));
    expect(checked(from, 'Took these')).toBe('false');
    expect(checked(from, 'Some are different')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Add IS1108' }));
    expect(screen.getByRole('button', { name: 'Didn’t take IS1108' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Move IS1108/ }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Y1 ST' }));
    await waitFor(() => expect(within(section('Y1ST')!).getByText('IS1108')).toBeTruthy());
    expect(screen.getByRole('status').textContent).toMatch(/Moved IS1108 to Y1 Special term/);

    // Other semesters have nothing confirmed: creating the plan asks first, and one tap confirms a whole semester.
    fireEvent.click(screen.getByRole('button', { name: 'Create my plan' }));
    expect(await screen.findByText(/^Nothing ticked in/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tick them now' }));
    expect(document.activeElement?.textContent).toBe('Took these');
    const ticked = (document.activeElement as HTMLElement).closest('section')!.id.replace('history-', '');
    fireEvent.click(document.activeElement as HTMLElement);
    expect(within(section(ticked)!).queryAllByRole('button', { name: /^Add / })).toHaveLength(0);

    // × marks a usual course not taken; Add takes it back.
    const dropOne = within(section(ticked)!).getAllByRole('button', { name: /^Didn’t take / })[0]!;
    const code = dropOne.getAttribute('aria-label')!.replace('Didn’t take ', '');
    expect(checked(ticked, 'Took these')).toBe('true');
    fireEvent.click(dropOne);
    expect(checked(ticked, 'Some are different')).toBe('true');
    expect(checked(ticked, 'Took these')).toBe('false');
    fireEvent.click(within(section(ticked)!).getByRole('button', { name: `Add ${code}` }));
    expect(checked(ticked, 'Took these')).toBe('true');
    expect(checked(ticked, 'Some are different')).toBe('false');

    // Any course can be added from the search box.
    expect(within(section(ticked)!).getByRole('button', { name: /^Search to add a course/ })).toBeTruthy();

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
