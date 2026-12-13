import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../../../../packages/curriculum/test/load';
import { buildSemesters } from '@plannerpromax/domain';
import { fillAssumedHistory, followDate, guessCurrentSem, initialAnswers, swapUsual, tickAllUsual, unreviewedSems, type WizardState } from './answers';

const on = (iso: string) => new Date(`${iso}T12:00:00`);

describe('guessCurrentSem', () => {
  it('reads the semester from the date and matriculation year', () => {
    expect(guessCurrentSem(2024, 4, on('2026-12-05'))).toBe('Y3S1');
    // Sem 1 exams end on 5 Dec 2026, so the next day the student is planning Sem 2.
    expect(guessCurrentSem(2024, 4, on('2026-12-06'))).toBe('Y3S2');
    expect(guessCurrentSem(2024, 4, on('2026-12-09'))).toBe('Y3S2');
    expect(guessCurrentSem(2024, 4, on('2026-08-01'))).toBe('Y3S1');
    expect(guessCurrentSem(2024, 4, on('2027-01-15'))).toBe('Y3S2');
    expect(guessCurrentSem(2024, 4, on('2027-04-30'))).toBe('Y3S2');
  });

  it('treats the May to July special term as the coming Sem 1', () => {
    expect(guessCurrentSem(2024, 4, on('2026-06-01'))).toBe('Y3S1');
  });

  it('clamps to the programme', () => {
    expect(guessCurrentSem(2027, 4, on('2026-12-09'))).toBe('Y1S1');
    expect(guessCurrentSem(2020, 4, on('2026-12-09'))).toBe('Y4S2');
    expect(guessCurrentSem(2023, 3, on('2026-12-09'))).toBe('Y3S2');
  });

  it('follows the matriculation year until the student picks a semester', () => {
    const a = { ...initialAnswers(), matricYear: 2024 };
    followDate(a, 4, on('2026-12-09'));
    expect(a.currentSem).toBe('Y3S2');
    a.currentSemManual = true;
    a.matricYear = 2025;
    followDate(a, 4, on('2026-12-09'));
    expect(a.currentSem).toBe('Y3S2');
  });
});

describe('fillAssumedHistory', () => {
  const data = loadConfig();
  const senior = (): WizardState => ({
    ...initialAnswers(),
    matricYear: 2024,
    degreeId: 'soc-cs',
    currentSem: 'Y3S1',
    history: [{ code: 'CS1101S', title: 'Programming Methodology', units: 4, sem: 'Y1S1', grade: '' }],
  });

  it('suggests the usual past courses without ticking any, and leaves out what the student entered', () => {
    const a = senior();
    fillAssumedHistory(data, a);
    expect(a.assumedPool.length).toBeGreaterThan(5);
    expect(a.assumedPool.some((h) => h.code === 'CS1101S')).toBe(false);
    expect(a.history.map((h) => h.code)).toEqual(['CS1101S']);
  });

  it('leaves a requirement marked None yet out of Took all', () => {
    const a = senior();
    fillAssumedHistory(data, a);
    const choice = a.assumedPool.find((h) => (h.options?.length ?? 0) > 1)!;
    expect(choice.group).toBeTruthy();
    a.skipped = [choice.code];
    tickAllUsual(a, [choice.sem]);
    expect(a.history.some((h) => h.code === choice.code)).toBe(false);
    expect(a.history.some((h) => h.sem === choice.sem)).toBe(true);
  });

  it('ticks a semester at once, and swaps a usual course for another option', () => {
    const a = senior();
    fillAssumedHistory(data, a);
    tickAllUsual(a, ['Y1S1']);
    const y1s1 = a.assumedPool.filter((h) => h.sem === 'Y1S1').map((h) => h.code);
    expect(y1s1.length).toBeGreaterThan(0);
    for (const c of y1s1) expect(a.history.find((h) => h.code === c)?.assumed).toBeUndefined();
    expect(a.history.some((h) => h.sem === 'Y1S2')).toBe(false);
    expect(unreviewedSems(a, buildSemesters(2024, 4)).map((s) => s.id)).not.toContain('Y1S1');

    const choice = a.assumedPool.find((h) => (h.options?.length ?? 0) > 1)!;
    const other = choice.options!.find((c) => c !== choice.code)!;
    const { code: was, sem } = choice;
    swapUsual(a, was, { code: other, title: 'Other', units: 4 });
    expect(a.assumedPool.find((h) => h.code === other)?.sem).toBe(sem);
    expect(a.assumedPool.filter((h) => h.code === was && h.sem === sem)).toEqual([]);
  });

  it('starts over when the current semester changes', () => {
    const a = senior();
    fillAssumedHistory(data, a);
    const y3 = a.assumedPool.length;
    a.currentSem = 'Y2S1';
    fillAssumedHistory(data, a);
    expect(a.assumedPool.length).toBeGreaterThan(0);
    expect(a.assumedPool.length).toBeLessThan(y3);
    expect(a.assumedPool.every((h) => h.sem.startsWith('Y1'))).toBe(true);
  });

  it('adds nothing in the first semester', () => {
    const a: WizardState = { ...senior(), currentSem: 'Y1S1', history: [] };
    fillAssumedHistory(data, a);
    expect(a.history).toEqual([]);
  });
});
