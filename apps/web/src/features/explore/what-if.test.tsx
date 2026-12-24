import { assumedHistory, buildDraftPlan, draftToPlanContent, type SetupAnswers } from '@plannerpromax/curriculum';
import { emptyPlan, planSchema, type Plan } from '@plannerpromax/domain';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadCurriculum } from '@/lib/curriculum';
import { db } from '@/lib/db';
import { previewCodes, scenarioName, WhatIf } from './what-if';

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

let plan: Plan;

beforeAll(async () => {
  const data = await loadCurriculum();
  const base: SetupAnswers = {
    matricYear: 2024,
    degreeId: 'soc-cs',
    combination: { secondDegree: null, secondMajors: [], minors: [], totalUnits: null },
    currentSem: 'Y2S1',
    exchangeSems: [],
    internships: [],
    history: [],
    prefer: [],
  };
  const a = { ...base, history: assumedHistory(data, base).map((h) => ({ ...h, grade: '' as const, assumed: true })) };
  let n = 0;
  const content = draftToPlanContent(data, a, buildDraftPlan(data, a)!, () => `m${n++}`);
  plan = planSchema.parse(emptyPlan({ id: 'p1', name: 'My plan', matricYear: 2024, currentSem: 'Y2S1', degreeId: 'soc-cs', combination: a.combination, ...content }));
  await db.plans.put(plan);
});

afterEach(async () => {
  cleanup();
  await db.plans.where('id').notEqual('p1').delete();
});

describe('what if', () => {
  it('only offers drops for things the plan has', () => {
    render(<WhatIf plan={plan} />);
    expect(screen.getByRole('radio', { name: 'Add a minor' })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Drop a minor' })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Skip exchange' })).toBeNull();
  });

  it('tries a minor side by side and keeps it as a new plan without touching this one', async () => {
    render(<WhatIf plan={plan} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Add a minor' }));
    fireEvent.change(await screen.findByRole('combobox', { name: 'Minor' }, { timeout: 10_000 }), { target: { value: 'economics' } });
    fireEvent.click(screen.getByRole('button', { name: /^Economics/ }));
    expect((await screen.findByText(/^New courses/)).parentElement!.textContent).toMatch(/EC1101E/);
    expect(screen.getByRole('status').textContent).toMatch(/^Fits in 8 semesters/);
    // the minor uses up unrestricted electives: that row is marked as changed
    expect(screen.getAllByRole('row').find((r) => r.textContent?.startsWith('Free electives'))?.textContent).toBe('Free electives (changes)40u24u');

    fireEvent.click(screen.getByRole('button', { name: 'Keep as a new plan' }));
    await screen.findByText(/Saved as “My plan \+ Minor in Economics”/);
    expect(screen.getByRole('link', { name: 'Compare plans' }).getAttribute('href')).toBe('/compare');
    const all = await db.plans.toArray();
    expect(all).toHaveLength(2);
    expect(all.find((p) => p.id === 'p1')).toEqual(plan);
    expect(all.find((p) => p.id !== 'p1')?.combination?.minors).toEqual(['minor-economics']);

    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    await waitFor(() => expect(screen.queryByText(/^New courses/)).toBeNull());
  });

  it('says when finishing early does not fit', async () => {
    render(<WhatIf plan={plan} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Finish a semester early' }));
    expect((await screen.findByRole('status', {}, { timeout: 10_000 })).textContent).toMatch(/u won't fit; you'd need a special term/);
  });
});

describe('helpers', () => {
  it('names scenarios without clashing', () => {
    expect(scenarioName('My plan', 'Minor in X', [])).toBe('My plan + Minor in X');
    expect(scenarioName('My plan', 'Minor in X', ['My plan + Minor in X'])).toBe('My plan + Minor in X 2');
  });
  it('shows the first codes and counts the rest', () => {
    expect(previewCodes(['A', 'B', 'C'], 2)).toEqual({ shown: ['A', 'B'], more: 1 });
  });
});
