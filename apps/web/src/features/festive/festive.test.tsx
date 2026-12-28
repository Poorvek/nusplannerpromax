import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EXTRAS_KEY, parseExtras } from '@/lib/extras';
import { FestiveDecor } from './festive-decor';
import { festiveOn } from './festivals';

const on = (day: string) => festiveOn(new Date(`${day}T12:00:00+08:00`));

describe('festiveOn', () => {
  it('runs Christmas from a week before to two days after, then hands over to New Year', () => {
    expect(on('2026-12-17')).toBeNull();
    expect(on('2026-12-18')?.festival).toBe('christmas');
    expect(on('2026-12-27')?.festival).toBe('christmas');
    expect(on('2026-12-28')).toEqual({ festival: 'newYear', greeting: 'Happy 2027' });
    expect(on('2027-01-03')).toEqual({ festival: 'newYear', greeting: 'Happy 2027' });
    expect(on('2027-01-04')).toBeNull();
  });

  it('covers the moving holidays, and only in years with known dates', () => {
    expect(on('2027-02-06')?.festival).toBe('chineseNewYear');
    expect(on('2027-03-10')?.festival).toBe('hariRayaPuasa');
    expect(on('2027-08-09')?.festival).toBe('nationalDay');
    expect(on('2027-10-28')?.festival).toBe('deepavali');
    expect(on('2028-02-06')).toBeNull();
    expect(on('2027-02-09')?.festival).toBe('chineseNewYear');
    expect(on('2027-02-10')).toBeNull();
    expect(on('2027-08-11')?.festival).toBe('nationalDay');
    expect(on('2027-08-12')).toBeNull();
  });

  it('only greets on the quieter days, and shows nothing on Good Friday', () => {
    expect(on('2027-05-20')).toEqual({ festival: null, greeting: 'Happy Vesak Day' });
    expect(on('2027-03-26')).toBeNull();
  });

  it("goes by Singapore's date", () => {
    // Still 17 Dec in London, already 18 Dec in Singapore.
    expect(festiveOn(new Date('2026-12-17T17:00:00Z'))?.festival).toBe('christmas');
  });
});

describe('FestiveDecor', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ now: new Date('2026-12-24T12:00:00+08:00'), toFake: ['Date'] });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('decorates during a holiday, with the pictures hidden from screen readers', () => {
    const { container } = render(<FestiveDecor />);
    expect(container.querySelector('[data-festive="christmas"]')).toBeTruthy();
    expect([...container.querySelectorAll('svg')].every((s) => s.closest('[aria-hidden]'))).toBe(true);
  });

  it('changes from Christmas to New Year fireworks at midnight, in a tab left open', () => {
    vi.setSystemTime(new Date('2026-12-27T23:59:00+08:00'));
    const { container } = render(<FestiveDecor />);
    expect(container.querySelector('.festive-fireworks')).toBeNull();
    vi.setSystemTime(new Date('2026-12-28T00:00:10+08:00'));
    fireEvent(document, new Event('visibilitychange'));
    expect(container.querySelector('[data-festive="newYear"] .festive-fireworks')).toBeTruthy();
    expect([...container.querySelectorAll('.festive-hang text')].slice(0, 4).map((t) => t.textContent)).toEqual(['2', '0', '2', '7']);
  });

  it('turns off at once from its own button, and stays off', () => {
    const { container } = render(<FestiveDecor />);
    fireEvent.click(screen.getByRole('button', { name: 'Hide decorations' }));
    expect(container.innerHTML).toBe('');
    expect(parseExtras(localStorage.getItem(EXTRAS_KEY)).festiveTouches).toBe(false);
  });

  it('shows nothing once turned off, or on an ordinary day', () => {
    localStorage.setItem(EXTRAS_KEY, '{"festiveTouches":false}');
    expect(render(<FestiveDecor />).container.innerHTML).toBe('');
    localStorage.clear();
    vi.setSystemTime(new Date('2027-01-20T12:00:00+08:00'));
    expect(render(<FestiveDecor />).container.innerHTML).toBe('');
  });
});
