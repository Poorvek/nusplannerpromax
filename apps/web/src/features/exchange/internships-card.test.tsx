import type { Plan, Semester } from '@plannerpromax/domain';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { InternshipsCard } from './internships-card';
import { internshipPresets, periodFor, periodMode, periodOptions } from './internships';

const sem = (year: number, type: 1 | 2 | 3, index: number): Semester => {
  const t = type === 3 ? 'ST' : `S${type}`;
  return { id: `Y${year}${t}`, label: `Y${year} ${type === 3 ? 'Special term' : `Sem ${type}`}`, academicLabel: `AY${year}`, nusmodsYear: '2025-2026', year, type, index };
};
const semesters = [sem(1, 1, 0), sem(1, 2, 1), sem(1, 3, 2), sem(2, 1, 3), sem(2, 2, 4), sem(2, 3, 5)];

function Harness({ exchange = [] as string[], degreeId = 'soc-bais' }) {
  const [plan, setPlan] = useState({ degreeId, currentSem: 'Y1S2', exchangeSems: exchange, internships: [], slots: [] } as unknown as Plan);
  const update = (_: string, fn: (d: Plan) => void) =>
    setPlan((p) => {
      const d = structuredClone(p);
      fn(d);
      return d;
    });
  return (
    <>
      <InternshipsCard plan={plan} semesters={semesters} update={update} />
      <output data-testid="plan">{JSON.stringify(plan.internships)}</output>
    </>
  );
}
const stored = () => JSON.parse(screen.getByTestId('plan').textContent!)[0];

afterEach(cleanup);

describe('internships card', () => {
  it('adds ATAP with its course code and 12 units, and sets the dates from the semester', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: /ATAP/ }));
    expect(stored()).toMatchObject({ name: 'ATAP', code: 'CP3880', credit: '12 units', sem: 'Y2S1', period: 'Aug to Dec' });
    expect(screen.getByText('CP3880')).toBeTruthy();
    // Changing the term length and the semester keeps both in step.
    fireEvent.click(screen.getByRole('radio', { name: /Special term \+ Sem/ }));
    expect(stored().period).toBe('May to Dec');
    fireEvent.click(screen.getByRole('radio', { name: /Y2 Sem 2/ }));
    expect(stored().period).toBe('Jan to Jul');
  });

  it('hides past and exchange semesters, and checks the course code for Other', () => {
    render(<Harness exchange={['Y2S1']} />);
    fireEvent.click(screen.getByRole('button', { name: /Other/ }));
    expect(screen.queryByRole('radio', { name: /Y1 Sem 1/ })).toBeNull();
    expect(screen.queryByRole('radio', { name: /Y2 Sem 1/ })).toBeNull();
    const code = screen.getByLabelText(/^Course code/);
    fireEvent.change(code, { target: { value: 'hello' } });
    fireEvent.blur(code);
    expect(screen.getByText('Use a course code like CP3880.')).toBeTruthy();
    expect(stored().code).toBe('');
    fireEvent.change(code, { target: { value: 'is4010' } });
    fireEvent.blur(code);
    expect(stored().code).toBe('IS4010');
  });
});

describe('period', () => {
  it('derives months from the semester', () => {
    expect(periodFor(semesters[0]!, 'sem')).toBe('Aug to Dec');
    expect(periodFor(semesters[1]!, 'sem')).toBe('Jan to May');
    expect(periodFor(semesters[0]!, 'extended')).toBe('May to Dec');
    expect(periodOptions(semesters[2]!)).toHaveLength(1);
    expect(periodMode(semesters[0]!, 'May to Dec')).toBe('extended');
    expect(periodMode(semesters[0]!, 'May to Dec ')).toBe('extended');
    expect(periodMode(semesters[0]!, 'whenever')).toBeNull();
  });

  it('offers each faculty its own internships', () => {
    render(<Harness degreeId="cde-mechanical-engineering" />);
    expect(screen.queryByRole('button', { name: /ATAP/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Industrial attachment/ }));
    expect(stored()).toMatchObject({ code: 'EG3611A', credit: '10 units' });
    expect(internshipPresets('chs-fass-economics')[0]!.code).toBe('FAS2551');
    expect(internshipPresets('medicine-mbbs').map((p) => p.label)).toEqual(['Other']);
  });
});
