// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { buildSemesters, emptyPlan } from '@plannerpromax/domain';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AlertStack } from '@/features/alerts/alert-stack';
import { DayPromptCard } from './day-prompt-card';

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => () => {}, Link: () => null }));

const semesters = buildSemesters(2025);
// An ordinary teaching week, so no results or CourseReg prompt comes ahead of the task due today.
vi.useFakeTimers({ shouldAdvanceTime: true });
vi.setSystemTime(new Date('2026-09-09T12:00:00+08:00'));
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Singapore' });
const plan = {
  ...emptyPlan({ id: 'p', name: 'P', matricYear: 2025, degreeId: 'soc-is', currentSem: 'Y2S1' }),
  tasks: [{ id: 't', title: 'Submit form', date: today, sem: null, done: false }],
};
const view = (open: boolean) => (
  <>
    <AlertStack items={[]} health={100} dismissedCount={0} open={open} onOpenChange={() => {}} onDismiss={() => {}} onRestore={() => {}} />
    <DayPromptCard plan={plan} semesters={semesters} />
  </>
);
const card = () => document.querySelector('[data-day-prompt]')!;
const onPhone = (phone: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: phone && query.includes('max-width'), addEventListener: () => {}, removeEventListener: () => {} }));

afterAll(() => vi.useRealTimers());
beforeEach(() => onPhone(true));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function show() {
  const r = render(view(false));
  await act(() => vi.advanceTimersByTimeAsync(1_500));
  await screen.findByRole('dialog', { name: 'Submit form' });
  return r;
}

describe('the day prompt on a phone', () => {
  it('steps aside while the alert list is open', async () => {
    const { rerender } = await show();
    expect(card().classList.contains('hidden')).toBe(false);
    rerender(view(true));
    expect(card().classList.contains('hidden')).toBe(true);
    rerender(view(false));
    expect(card().classList.contains('hidden')).toBe(false);
  });
  it('leaves room under the page, and gives it back', async () => {
    const { unmount } = await show();
    expect(document.body.style.paddingBottom).not.toBe('');
    unmount();
    expect(document.body.style.paddingBottom).toBe('');
  });
});

describe('the day prompt on desktop', () => {
  it('stays put and adds no room', async () => {
    onPhone(false);
    const { rerender } = await show();
    rerender(view(true));
    expect(card().classList.contains('hidden')).toBe(false);
    expect(document.body.style.paddingBottom).toBe('');
  });
});
