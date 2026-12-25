import { emptyPlan, newModule, type PlanModule } from '@plannerpromax/domain';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { creditFor, guessSystem } from './credit-systems';
import { MappedCourseRow } from './mapped-course-row';

function Harness({ init }: { init: Partial<PlanModule> }) {
  const [m, setM] = useState(newModule({ id: 'm1', code: 'CS3230', sem: 'Y3S1', units: 4, exchange: true, grading: 'EXCH', hostCredits: 5, ...init }));
  return (
    <>
      <MappedCourseRow
        m={m}
        rate={{ hostCredits: 30, nusUnits: 20 }}
        systemLabel="ECTS"
        categories={['UE', 'CORE']}
        programmes={['Minor: Management']}
        edit={(_, fn) =>
          setM((prev) => {
            const d = structuredClone(prev);
            fn(d);
            return d;
          })
        }
        onRemove={() => {}}
        onChangeCourse={() => {}}
      />
      <output data-testid="m">{JSON.stringify(m)}</output>
    </>
  );
}
const stored = (): PlanModule => JSON.parse(screen.getByTestId('m').textContent!);

afterEach(cleanup);

describe('mapped exchange course', () => {
  it('can also count for a minor', () => {
    render(<Harness init={{}} />);
    const minor = screen.getByRole('button', { name: 'Minor: Management' });
    fireEvent.click(minor);
    expect(stored().programmes).toEqual(['Minor: Management']);
    expect(minor.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(minor);
    expect(stored().programmes).toEqual([]);
  });

  it('shows the converted value and sets NUS units from chips, the suggestion and Other', () => {
    render(<Harness init={{ hostCredits: 4 }} />);
    // 4 ECTS at 30 = 20u is 2.67u, rounded up to 3u like the NUS SEP calculator
    expect(screen.getByText(/3u at NUS, rounded up/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Use 3u/ }));
    expect(stored().units).toBe(3);
    fireEvent.click(screen.getByRole('radio', { name: '6u' }));
    expect(stored().units).toBe(6);
    expect(screen.getByRole('radio', { name: '6u' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: 'Other' }));
    const other = screen.getByLabelText(/Other NUS units/);
    fireEvent.change(other, { target: { value: '7' } });
    fireEvent.blur(other);
    expect(stored().units).toBe(7);
  });

  it('counts a host course as UE even when the NUS code is a major course', () => {
    render(<Harness init={{ category: 'CORE' }} />);
    fireEvent.click(screen.getByRole('radio', { name: 'UE' }));
    expect(stored().category).toBe('UE');
  });

  it('labels an unlisted NUS equivalent without changing the code', () => {
    render(<Harness init={{}} />);
    const field = screen.getByLabelText(/Unlisted NUS equivalent/);
    fireEvent.change(field, { target: { value: 'CS4xxx' } });
    fireEvent.blur(field);
    expect(stored()).toMatchObject({ code: 'CS3230', mappedAs: 'CS4xxx' });
  });
});

describe('several host courses', () => {
  it('adds one, converts the sum and removes it again', () => {
    render(<Harness init={{ hostCredits: 3 }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add another host course' }));
    const name = screen.getByLabelText('Host course 2 for CS3230');
    fireEvent.change(name, { target: { value: ' Graphs ' } });
    fireEvent.blur(name);
    const credits = screen.getByLabelText('Credits for host course 2 of CS3230');
    fireEvent.change(credits, { target: { value: '6' } });
    fireEvent.blur(credits);
    expect(stored().hostExtras).toEqual([{ name: 'Graphs', credits: 6 }]);
    expect(screen.getByText(/6u at NUS, rounded up/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove host course 2 for CS3230' }));
    expect(stored().hostExtras).toBeUndefined();
  });

  it('stops offering more at four extras', () => {
    render(<Harness init={{ hostExtras: Array.from({ length: 4 }, () => ({ name: '', credits: null })) }} />);
    expect(screen.queryByRole('button', { name: 'Add another host course' })).toBeNull();
  });
});

describe('course page link', () => {
  it('links an https address in the note or host course', () => {
    render(<Harness init={{ note: 'Syllabus (https://example.edu/cs101).' }} />);
    const link = screen.getByRole('link', { name: /Course page/ });
    expect(link.getAttribute('href')).toBe('https://example.edu/cs101');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noreferrer');
    cleanup();
    render(<Harness init={{ hostCourse: 'CS101 https://example.edu/a?b=1' }} />);
    expect(screen.getByRole('link', { name: /Course page/ }).getAttribute('href')).toBe('https://example.edu/a?b=1');
  });

  it('never links other schemes', () => {
    render(<Harness init={{ note: 'http://example.edu/?next=https://example.org javascript:alert(1) ftp://x.edu https://', hostCourse: 'www.example.edu' }} />);
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('credit systems', () => {
  it('guesses the system from the host university, defaulting to ECTS', () => {
    expect(guessSystem('KU Leuven')).toBe('ECTS');
    expect(guessSystem('University of California, Berkeley')).toBe('US');
    expect(guessSystem('')).toBe('ECTS');
    expect(guessSystem('Somewhere unknown')).toBe('ECTS');
    const p = emptyPlan({ id: 'p', name: 'p', matricYear: 2025, exchangeSems: ['Y3S1'] });
    expect(creditFor(p, 'Y3S1')).toMatchObject({ system: 'ECTS', hostCredits: 30, nusUnits: 20, saved: false });
    const saved = { ...p, exchangeCredit: { Y3S1: { system: 'JP', hostCredits: 2, nusUnits: 2 } } };
    expect(creditFor(saved, 'Y3S1')).toMatchObject({ system: 'JP', hostCredits: 2, saved: true });
  });
});

describe('mapping form syncing', () => {
  it('refreshes host fields after an edit elsewhere or undo without writing the old value back', () => {
    const m = newModule({ id: 'm', code: 'CS3230', sem: 'Y3S1', hostCourse: 'Before', hostCredits: 5 });
    const edit = vi.fn();
    const props = { rate: null, systemLabel: 'ECTS', categories: ['UE'], edit, onRemove() {}, onChangeCourse() {} };
    const { rerender } = render(<MappedCourseRow {...props} m={m} />);
    rerender(<MappedCourseRow {...props} m={{ ...m, hostCourse: 'After', hostCredits: 10 }} />);
    expect((screen.getByLabelText('Host course') as HTMLInputElement).value).toBe('After');
    expect((screen.getByLabelText(/Host credits/) as HTMLInputElement).value).toBe('10');
    fireEvent.blur(screen.getByLabelText('Host course'));
    expect(edit).not.toHaveBeenCalled();
  });
});
