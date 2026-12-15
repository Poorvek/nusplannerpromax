import { emptyPlan, planSchema } from '@plannerpromax/domain';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/lib/db';
import { useActivePlan } from '@/lib/hooks';
import { plans } from '@/lib/plans';
import { PlanPlanningWarnings, PlanningWarnings } from './planning-warnings';

const selection = { degreeId: 'soc-cs', matricYear: 2024, combination: { secondDegree: 'biz-bba', secondMajors: [], minors: [], totalUnits: null } };
const title = 'Double-degree planning is experimental';
function ActiveWarnings() {
  const state = useActivePlan();
  return state.status === 'ready' ? (
    <>
      <span>Ready: {state.plan.name}</span>
      <PlanPlanningWarnings plan={state.plan} />
    </>
  ) : null;
}

afterEach(async () => {
  cleanup();
  await db.plans.clear();
  await db.snapshots.clear();
  await db.meta.clear();
});

describe('persistent planning warnings', () => {
  it('survives remounts, saves acknowledgement and does not hide another plan’s warning', async () => {
    const first = await plans.create({ ...selection, name: 'First', currentSem: 'Y1S1' });
    const view = render(<ActiveWarnings />);
    await screen.findByRole('alert', { name: title });
    view.unmount();
    const reopened = render(<ActiveWarnings />);
    await screen.findByRole('alert', { name: title });
    fireEvent.click(screen.getByRole('button', { name: 'I understand' }));
    await waitFor(() => expect(screen.queryByRole('alert', { name: title })).toBeNull());
    expect((await db.plans.get(first.id))!.acknowledgedWarnings).toHaveLength(1);
    reopened.unmount();
    const acknowledged = render(<ActiveWarnings />);
    await screen.findByText('Ready: First');
    await waitFor(() => expect(screen.queryByRole('alert', { name: title })).toBeNull());
    await plans.create({ ...selection, name: 'Second', currentSem: 'Y1S1' });
    await screen.findByRole('alert', { name: title });
    acknowledged.unmount();
  });

  it('keeps a warning visible when acknowledgement cannot be saved', async () => {
    const fail = vi.fn().mockRejectedValue(new Error('Storage full'));
    render(<PlanningWarnings selection={selection} onAcknowledge={fail} />);
    fireEvent.click(screen.getByRole('button', { name: 'I understand' }));
    await screen.findByText(/Could not save your acknowledgement/);
    expect(screen.getByRole('alert', { name: title })).toBeTruthy();
  });

  it('updates immediately when a combination is selected or removed', () => {
    const onAcknowledge = vi.fn();
    const view = render(<PlanningWarnings selection={{ ...selection, combination: null }} onAcknowledge={onAcknowledge} />);
    expect(screen.queryByRole('alert')).toBeNull();
    view.rerender(<PlanningWarnings selection={selection} onAcknowledge={onAcknowledge} />);
    expect(screen.getByRole('alert', { name: title })).toBeTruthy();
    view.rerender(<PlanningWarnings selection={{ ...selection, combination: null }} onAcknowledge={onAcknowledge} />);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows an affected second degree with its official source', () => {
    render(<PlanningWarnings selection={{ ...selection, combination: { secondDegree: 'music-voice' } }} onAcknowledge={() => {}} />);
    expect(screen.getByRole('alert', { name: 'Curriculum credits need confirmation' }).textContent).toMatch(/MUA3191/);
    expect(screen.getByRole('link', { name: 'Official NUS source' }).getAttribute('href')).toMatch(/nus\.edu\.sg\/nusbulletin\/ay202425/);
  });

  it('loads older backups with an unacknowledged warning', () => {
    const old = { ...emptyPlan({ id: 'old', name: 'Old', matricYear: 2024 }), acknowledgedWarnings: undefined };
    expect(planSchema.parse(old).acknowledgedWarnings).toEqual([]);
  });
});
