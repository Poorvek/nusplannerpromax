import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { Tour, TOUR_STEPS as ALL_STEPS } from './tour';

// The finish-setup step only shows beside its card, which these tests don't render.
const TOUR_STEPS = ALL_STEPS.filter((s) => !s.optional);
import { finishTour, openTour, startTourAfterSetup } from './tour-store';

afterEach(async () => {
  cleanup();
  await act(() => finishTour());
  await db.meta.delete('tourDoneAt');
  await db.meta.delete('releaseNoticeSeen');
});

describe('guided tour', () => {
  it('shows once after setup, steps forward and back, and stays closed after Skip', async () => {
    render(
      <>
        <a href="/plan">Plan</a>
        <Tour />
      </>,
    );
    await act(() => startTourAfterSetup());
    const dialog = screen.getByRole('dialog', { name: 'Home' });
    expect(dialog.textContent).toContain(`1 of ${TOUR_STEPS.length}`);
    expect(document.activeElement?.textContent).toMatch(/Next/);
    expect(screen.queryByRole('button', { name: /Back/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    expect(screen.getByRole('dialog', { name: 'Plan' }).textContent).toContain(`2 of ${TOUR_STEPS.length}`);
    fireEvent.click(screen.getByRole('button', { name: /Back/ }));
    expect(screen.getByRole('dialog', { name: 'Home' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await db.meta.get('tourDoneAt')).toBeTruthy();

    // A second setup (another plan) does not show it again.
    await act(() => startTourAfterSetup());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('can be replayed, closes with Escape and finishes with Done', async () => {
    await db.meta.put({ key: 'tourDoneAt', value: new Date().toISOString() });
    render(<Tour />);
    act(() => openTour());
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    act(() => openTour());
    for (let i = 1; i < TOUR_STEPS.length; i++) fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    expect(screen.getByRole('dialog', { name: TOUR_STEPS.at(-1)!.title })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('keeps keyboard focus inside the card', async () => {
    render(<Tour />);
    act(() => openTour());
    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    const next = screen.getByRole('button', { name: /Next/ });
    next.focus();
    fireEvent.keyDown(next, { key: 'Tab' });
    expect(document.activeElement?.textContent).toBe('Skip');
  });

  it('shows new users where to find release notes in Settings', async () => {
    render(<Tour />);
    await act(() => startTourAfterSetup());
    for (let i = 0; i < TOUR_STEPS.findIndex((s) => s.title === 'Settings and data'); i++) {
      fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    }
    expect(screen.getByRole('dialog', { name: 'Settings and data' }).textContent).toContain('Help → What’s new');
  });
});
