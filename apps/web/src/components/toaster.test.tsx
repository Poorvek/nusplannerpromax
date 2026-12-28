import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { toast, Toaster } from './toaster';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('fades where it is, as Safari tints its bottom bar with anything dark parked at the edge', () => {
  vi.useFakeTimers();
  render(<Toaster planId="p" />);
  const box = screen.getByRole('status');
  act(() => toast('Saved'));
  expect(box.className).toMatch(/opacity-100/);
  act(() => vi.advanceTimersByTime(5000));
  expect(box.className).toMatch(/pointer-events-none translate-y-2 opacity-0/);
});
