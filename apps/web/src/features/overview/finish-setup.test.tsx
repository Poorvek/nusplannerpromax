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
  it('puts past gaps first and links to the next regular term ahead of special term', () => {
    const p = plan();
    p.slots.push(space('past', 'Y1S2'), space('current', 'Y2S1'), space('special', 'Y2ST'));
    render(<FinishSetup plan={p} semesters={semesters} checks={[]} />);
    expect(screen.getByText('Review Y1 Sem 2 history')).toBeTruthy();
    expect(screen.getByText('Choose courses for Y2 Sem 1')).toBeTruthy();
    expect(screen.getByText('Plan Y3 Sem 1')).toBeTruthy();
  });

  it('lists what setup left for later and stays dismissed', () => {
    render(<FinishSetup plan={plan()} semesters={semesters} checks={[{ name: 'Internship', detail: 'Check with your faculty.' } as ManualCheck]} />);
    const card = screen.getByRole('region', { name: 'Finish setting up' });
    expect(screen.getByText('Later')).toBeTruthy();
    expect(screen.getByText('This week')).toBeTruthy();
    expect(screen.queryByText('Now')).toBeNull();
    expect(card.textContent).toContain('2 spaces to fill');
    expect(card.textContent).toContain('1 requirement needs a semester');
    fireEvent.click(screen.getByRole('button', { name: 'Rules to check' }));
    expect(screen.getByText(/Check with your faculty/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('region', { name: 'Finish setting up' })).toBeNull();
    cleanup();
    render(<FinishSetup plan={plan()} semesters={semesters} checks={[]} />);
    expect(screen.queryByLabelText('Finish setting up')).toBeNull();
  });

  it('folds away and stays folded, still saying how many steps are left', () => {
    render(<FinishSetup plan={plan()} semesters={semesters} checks={[]} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: /Next steps/ }));
    expect(screen.queryByRole('listitem')).toBeNull();
    cleanup();
    render(<FinishSetup plan={plan()} semesters={semesters} checks={[]} />);
    expect(screen.queryByRole('listitem')).toBeNull();
    const header = screen.getByRole('button', { name: /Next steps/ });
    expect(header.textContent).toContain('2 steps');
    fireEvent.click(header);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });
});
