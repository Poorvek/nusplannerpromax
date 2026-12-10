import type { ManualCheck } from '@plannerpromax/curriculum';
import { buildSemesters, emptyPlan, type Plan, type Slot } from '@plannerpromax/domain';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FinishSetup } from './finish-setup';

vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { children: React.ReactNode }) => <a href="/plan">{children}</a> }));

const space = (id: string, sem: string | null): Slot => ({
  id,
  sem,
  units: 4,
  category: 'UE',
  programme: 'Primary degree',
  label: 'Unrestricted electives',
  detail: '',
  kind: 'elective',
  codes: [],
});
const plan = (): Plan => ({ ...emptyPlan({ id: 'p1', name: 'My plan', matricYear: 2025, currentSem: 'Y2S1' }), slots: [space('a', 'Y3S1'), space('b', 'Y3S2'), space('c', null)] });
const semesters = buildSemesters(2025, 4);

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('finish setting up', () => {
  it('lists what setup left for later and stays dismissed', () => {
    render(<FinishSetup plan={plan()} semesters={semesters} checks={[{ name: 'Internship', detail: 'Check with your faculty.' } as ManualCheck]} />);
    const card = screen.getByRole('region', { name: 'Finish setting up' });
    expect(card.textContent).toContain('2 elective spaces to fill');
    expect(card.textContent).toContain('1 requirement needs a semester');
    fireEvent.click(screen.getByRole('button', { name: 'Rules to check' }));
    expect(screen.getByText(/Check with your faculty/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('region', { name: 'Finish setting up' })).toBeNull();
    cleanup();
    render(<FinishSetup plan={plan()} semesters={semesters} checks={[]} />);
    expect(screen.queryByLabelText('Finish setting up')).toBeNull();
  });
});
