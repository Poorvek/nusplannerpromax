import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
  it('asks about exchange and internships, then confirms and edits past courses', async () => {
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
    await screen.findByText(/checked against NUS/i);
    // Chrome returns a promise from scrollTo.
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => Promise.resolve() as never);
    next();
    await screen.findByLabelText('Search minors');
    // The next step opens at its top.
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    scrollTo.mockRestore();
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
    // The host university sits with the exchange answers, before the internship question.
    const host = screen.getByRole('group', { name: 'Host university for Y3 Sem 2' });
    expect(host.compareDocumentPosition(screen.getByRole('radiogroup', { name: 'Doing an internship for credit?' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(within(exchange).getByRole('radio', { name: 'Not sure' }));
    expect(screen.queryByRole('group', { name: 'Host university for Y3 Sem 2' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Y3 Sem 2' })).toBeNull();

    const internship = screen.getByRole('radiogroup', { name: 'Doing an internship for credit?' });
    expect(screen.queryByRole('group', { name: 'Add an internship' })).toBeNull();
    fireEvent.click(within(internship).getByRole('radio', { name: 'Yes' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Add an internship' })).getAllByRole('button')[0]!);
    expect(screen.getAllByRole('textbox', { name: 'Name' })).toHaveLength(1);
    fireEvent.click(within(internship).getByRole('radio', { name: 'No' }));
    expect(screen.queryAllByRole('textbox', { name: 'Name' })).toHaveLength(0);
    next();

    // Each past semester asks once.
    const from = (await screen.findByText('IS1108')).closest('section')!.id.replace('history-', '');
    const usual = (id: string) => within(section(id)!).getByRole('radiogroup', { name: /^Usual courses in/ });
    const checked = (id: string, name: string) => within(usual(id)).getByRole('radio', { name }).getAttribute('aria-checked');
    expect(within(section(from)!).getByText(/^Unconfirmed/)).toBeTruthy();
    expect(checked(from, 'I took these')).toBe('false');
    expect(checked(from, 'Some are different')).toBe('false');
    expect(screen.queryByRole('button', { name: /^Move / })).toBeNull();

    // Opening edit mode alone leaves the semester unanswered. Confirming accepts the suggestions.
    fireEvent.click(within(usual(from)).getByRole('radio', { name: 'Some are different' }));
    expect(checked(from, 'I took these')).toBe('false');
    expect(checked(from, 'Some are different')).toBe('true');
    expect(screen.queryByRole('button', { name: 'Add IS1108' })).toBeNull();
    fireEvent.click(within(usual(from)).getByRole('radio', { name: 'I took these' }));
    expect(checked(from, 'I took these')).toBe('true');
    expect(within(section(from)!).getByText('Confirmed')).toBeTruthy();
    expect(section(from)!.querySelector('[data-looks-right]')).toBeNull();

    // × then I took these keeps the course removed.
    fireEvent.click(within(usual(from)).getByRole('radio', { name: 'Some are different' }));
    fireEvent.click(screen.getByRole('button', { name: 'Didn’t take IS1108' }));
    fireEvent.click(within(usual(from)).getByRole('radio', { name: 'I took these' }));
    expect(screen.getByRole('button', { name: 'Add IS1108' })).toBeTruthy();
    expect(checked(from, 'Some are different')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Add IS1108' }));
    expect(screen.getByRole('button', { name: 'Didn’t take IS1108' })).toBeTruthy();
    expect(checked(from, 'I took these')).toBe('true');

    // Other semesters have nothing confirmed: creating the plan asks first, and one tap confirms a whole semester.
    next();
    expect(await screen.findByText(/^Nothing ticked in/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tick them now' }));
    expect(document.activeElement?.textContent).toBe('I took these');
    const ticked = (document.activeElement as HTMLElement).closest('section')!.id.replace('history-', '');
    fireEvent.click(document.activeElement as HTMLElement);
    expect(within(section(ticked)!).queryAllByRole('button', { name: /^Add / })).toHaveLength(0);

    // × marks a usual course not taken; Add takes it back.
    const dropOne = within(section(ticked)!).getAllByRole('button', { name: /^Didn’t take / })[0]!;
    const code = dropOne.getAttribute('aria-label')!.replace('Didn’t take ', '');
    expect(checked(ticked, 'I took these')).toBe('true');
    fireEvent.click(dropOne);
    expect(checked(ticked, 'Some are different')).toBe('true');
    expect(checked(ticked, 'I took these')).toBe('false');
    fireEvent.click(within(section(ticked)!).getByRole('button', { name: `Add ${code}` }));
    expect(checked(ticked, 'I took these')).toBe('true');
    expect(checked(ticked, 'Some are different')).toBe('false');

    // Any course can be added from the search box.
    expect(within(section(ticked)!).getByRole('button', { name: /^Search to add a course/ })).toBeTruthy();

    next();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue anyway' }));

    // The last step picks the look, starting from Light and Plain. The steps before it have no theme switch.
    expect(screen.queryByRole('radiogroup', { name: 'Theme' })).toBeNull();
    await screen.findByRole('heading', { name: 'Pick your look' });
    expect(screen.getByRole('button', { name: 'Light', pressed: true })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Plain', pressed: true })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Meadow' }));
    expect(screen.getByRole('button', { name: 'Meadow', pressed: true })).toBeTruthy();
    // The preview follows each choice, and the theme is picked here too, once.
    expect(screen.getByRole('img', { name: 'Preview: dock, Meadow background' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Light' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create my plan' }));

    // Only what the student ticked counts as taken; nothing is a guess.
    await waitFor(async () => expect(await db.plans.count()).toBe(1), { timeout: 10_000 });
    const plan = (await db.plans.toArray())[0]!;
    expect(plan.modules.find((m) => m.code === 'IS1108')!.sem).toBe(from);
    expect(plan.modules.some((m) => m.assumed)).toBe(false);
    expect(plan.modules.some((m) => m.sem === ticked && m.final === false)).toBe(true);

    // The tour opens once, right after setup.
    expect(await screen.findByRole('dialog', { name: 'Home' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await db.meta.get('tourDoneAt')).toBeTruthy();
  }, 30_000);
});
