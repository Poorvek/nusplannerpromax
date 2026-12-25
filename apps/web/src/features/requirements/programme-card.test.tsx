import type { ProgrammeProgress } from '@plannerpromax/curriculum';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProgrammeCard } from './requirements-view';

afterEach(cleanup);

const part = (shared?: string[]): ProgrammeProgress => ({
  key: 'minor-x',
  kind: 'Minor',
  name: 'X',
  units: 20,
  doneUnits: 0,
  plannedUnits: 20,
  groups: [],
  baskets: [],
  notes: [],
  sources: [['Programme listing', 'https://example.test/x']],
  check: { checked: true, gaps: [] },
  ...(shared ? { shared } : {}),
});
const show = (shared?: string[]) => render(<ProgrammeCard p={part(shared)} onAdd={vi.fn()} />).container.textContent!;

describe('courses a programme shares with the degree', () => {
  it('names at most four, then says how many more', () => {
    const text = show(['A1', 'B1', 'C1', 'D1', 'E1', 'F1']);
    expect(text).toContain('6 courses also count towards your degree: A1, B1, C1, D1, +2 more.');
    expect(text).toContain('Check how many your programme lets you share.');
  });

  it('reads right for one course', () => {
    expect(show(['A1'])).toContain('1 course also counts towards your degree: A1.');
  });

  it('says nothing when none are shared', () => {
    expect(show()).not.toContain('your degree');
  });
});
