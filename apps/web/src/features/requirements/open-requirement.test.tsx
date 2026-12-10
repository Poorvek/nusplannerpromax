import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Plan, Slot } from '@plannerpromax/domain';
import { OpenRequirementRow, type OpenRequirement } from './open-requirement';

afterEach(cleanup);

const space: Slot = {
  id: 's1',
  sem: 'Y1S2',
  units: 4,
  category: 'GE-DA',
  label: 'Data Literacy',
  detail: '',
  programme: '',
  codes: ['GEA1000', 'ST1131'],
  kind: 'elective',
  suggest: { code: 'GEA1000', title: 'Quantitative Reasoning with Data', units: 4 },
};
const plan = { id: 'p', modules: [], slots: [space] } as unknown as Plan;
const list = ['GEA1000', 'GEA1001', 'GEA1002', 'GEA1003', 'GEA1004', 'GEA1005', 'GEA1006'].map((c) => ({ moduleCode: c, title: `Course ${c}` }));

describe('an open requirement', () => {
  it('opens to its suggestion and the courses that count, without repeating the suggestion', () => {
    const showAll = vi.fn();
    const pickFor = vi.fn();
    const req: OpenRequirement = {
      key: 'GE-DA',
      name: 'Data Literacy',
      spaces: [space],
      filters: [{ category: 'GE-DA', label: 'Data Literacy', test: (c) => c.startsWith('GEA'), browse: true, hint: '' }],
      category: 'GE-DA',
      showAll,
      pickFor,
    };
    render(<OpenRequirementRow req={req} ctx={{ plan, data: null, list: list as never, year: 2025, fallbackSem: 'Y1S2' }} aside="Open" />);
    expect(screen.queryByRole('button', { name: /^Add GEA1000 for/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Data Literacy/ }));
    expect(screen.getByRole('button', { name: 'Add GEA1000 for Data Literacy' })).toBeTruthy();
    const courses = screen.getByRole('list', { name: 'Courses for Data Literacy' });
    expect(courses.textContent).not.toContain('GEA1000');
    expect(courses.querySelectorAll('li')).toHaveLength(5);

    fireEvent.click(screen.getByRole('button', { name: 'Show all 6' }));
    expect(showAll).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Other options' }));
    expect(pickFor).toHaveBeenCalledWith(space);
  });
});
