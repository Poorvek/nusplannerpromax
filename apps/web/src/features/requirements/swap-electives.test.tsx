import { emptyCombination, requirementProgress } from '@plannerpromax/curriculum';
import { buildSemesters, emptyPlan, newModule } from '@plannerpromax/domain';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { loadConfig } from '../../../../../packages/curriculum/test/load';
import { stillNeeded, SwapElectives, swappableElectives } from './swap-electives';

afterEach(cleanup);
const data = loadConfig();
const semesters = buildSemesters(2025, 4);
const course = (code: string, sem: string, over = {}) => newModule({ id: code, code, sem, units: 4, category: 'UE', ...over });
const plan = {
  ...emptyPlan({ id: 'p', name: 'P', matricYear: 2025, degreeId: 'soc-bais', currentSem: 'Y2S2' }),
  combination: { ...emptyCombination(), minors: ['minor-entrepreneurship'] },
  modules: [
    course('MUA1163', 'Y4S2'),
    course('PL1101E', 'Y3S1'),
    course('EL1101E', 'Y1S1'),
    course('SC1101E', 'Y2S2', { grade: 'A', final: true }),
    course('GL1101E', 'Y3S2', { exchange: true }),
    course('IS2218', 'Y3S2', { category: 'CORE' }),
    course('MKT1705X', 'Y3S1'),
    course('MNO1706X', 'Y3S1'),
    course('IS3251', 'Y3S2'),
  ],
};
const progress = requirementProgress(data, plan)!;

it('offers only planned electives that nothing else needs, soonest first', () => {
  expect(swappableElectives(plan, semesters, progress).map((m) => m.code)).toEqual(['PL1101E', 'MUA1163']);
});

it('asks for the basket that is still short', () => {
  const need = stillNeeded(progress.parts[0]!);
  expect(need.label).toBe('Entrepreneurship: Advanced entrepreneurship');
  expect(need.codes).toContain('BSN3703');
  expect(need.codes).not.toContain('MKT1705X');
});

it('hands over the elective to swap', () => {
  const onSwap = vi.fn();
  render(<SwapElectives electives={[plan.modules[1]!]} semesters={semesters} onSwap={onSwap} />);
  expect(screen.getByText('Y3 Sem 1')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Swap PL1101E' }));
  expect(onSwap).toHaveBeenCalledWith(plan.modules[1]);
});
