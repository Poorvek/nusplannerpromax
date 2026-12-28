import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AlertStack } from './alert-stack';

afterEach(() => { cleanup(); vi.useRealTimers(); });

it('opens after one second of mouse hover, cancels early exits and handles clicks immediately', () => {
  vi.useFakeTimers();
  const change = vi.fn();
  render(<AlertStack items={[]} health={100} dismissedCount={1} open={false}
    onOpenChange={change} onDismiss={() => {}} onRestore={() => {}} />);
  const pill = screen.getByRole('button', { name: /dismissed/ });
  const mouse = { pointerType: 'mouse' };
  fireEvent.pointerOver(pill, mouse);
  act(() => vi.advanceTimersByTime(999));
  expect(change).not.toHaveBeenCalled();
  fireEvent.pointerOut(pill, mouse);
  act(() => vi.advanceTimersByTime(1000));
  expect(change).not.toHaveBeenCalled();
  fireEvent.pointerOver(pill, mouse);
  act(() => vi.advanceTimersByTime(1000));
  expect(change).toHaveBeenCalledWith(true);
  change.mockClear();
  fireEvent.pointerOver(pill, mouse);
  fireEvent.click(pill);
  expect(change).toHaveBeenCalledWith(true);
  act(() => vi.advanceTimersByTime(1000));
  expect(change).toHaveBeenCalledTimes(1);
});
