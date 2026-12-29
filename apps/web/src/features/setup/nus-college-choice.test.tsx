import { loadCurriculum } from '@/lib/curriculum';
import type { CurriculumData } from '@plannerpromax/curriculum';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { initialAnswers, type WizardState } from './answers';
import { StepDegree } from './steps';

let data: CurriculumData;
beforeAll(async () => {
  data = await loadCurriculum();
});
afterEach(cleanup);

let answers: WizardState;
function Step({ start }: { start: Partial<WizardState> }) {
  const [a, setA] = useState<WizardState>({ ...initialAnswers(), ...start });
  answers = a;
  return (
    <StepDegree
      data={data}
      a={a}
      set={(change) =>
        setA((prev) => {
          const next = structuredClone(prev);
          change(next);
          return next;
        })
      }
    />
  );
}
const chip = () => screen.queryByRole('button', { name: 'NUS College student' });

describe('NUS College student in setup', () => {
  it('is offered for a covered degree and switches on and off', () => {
    render(<Step start={{ matricYear: 2025, facultyId: 'computing', degreeId: 'soc-cs' }} />);
    expect(chip()!.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(chip()!);
    expect(chip()!.getAttribute('aria-pressed')).toBe('true');
    expect(answers.combination.nusCollege).toBe(true);
    fireEvent.click(chip()!);
    expect(answers.combination).not.toHaveProperty('nusCollege');
  });

  it('is hidden for medicine', () => {
    render(<Step start={{ matricYear: 2025, facultyId: 'medicine', degreeId: 'medicine-mbbs' }} />);
    expect(chip()).toBeNull();
  });

  it('is greyed out for Business AY2026/27, saying why', () => {
    render(<Step start={{ matricYear: 2026, facultyId: 'business', degreeId: 'biz-bba' }} />);
    expect(chip()).toHaveProperty('disabled', true);
    screen.getByText('Not published for your intake yet.');
  });

  it('drops the choice when the intake or degree changes to one it does not cover', () => {
    render(<Step start={{ matricYear: 2025, facultyId: 'business', degreeId: 'biz-bba' }} />);
    fireEvent.click(chip()!);
    fireEvent.click(screen.getByRole('radio', { name: 'AY2024/25' }));
    expect(answers.combination.nusCollege).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'AY2026/27' }));
    expect(answers.combination).not.toHaveProperty('nusCollege');
    fireEvent.click(screen.getByRole('radio', { name: 'AY2025/26' }));
    expect(chip()!.getAttribute('aria-pressed')).toBe('false');
  });
});
