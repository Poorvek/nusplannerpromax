import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useGlide } from './glide';

function Options({ value }: { value: string }) {
  const marker = useGlide(value);
  return <div>{['one', 'two'].map((name) => <button key={name}>{name}{name === value && marker}</button>)}</div>;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each([true, false])('honours reduced motion (%s) when changing selection', (reduce) => {
  vi.stubGlobal('matchMedia', () => ({ matches: reduce }));
  const animate = vi.fn(() => ({ cancel: vi.fn() }));
  const previous = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate');
  Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true });
  try {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 90, 40));
    const view = render(<Options value="one" />);
    expect(animate).not.toHaveBeenCalled();
    view.rerender(<Options value="two" />);
    expect(animate).toHaveBeenCalledTimes(reduce ? 0 : 1);
  } finally {
    if (previous) Object.defineProperty(HTMLElement.prototype, 'animate', previous);
    else Reflect.deleteProperty(HTMLElement.prototype, 'animate');
  }
});
