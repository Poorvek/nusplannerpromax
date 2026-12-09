import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../../../../packages/curriculum/test/load';
import { fillAssumedHistory, followDate, guessCurrentSem, initialAnswers, type WizardState } from './answers';

const on = (iso: string) => new Date(`${iso}T12:00:00`);

describe('guessCurrentSem', () => {
  it('reads the semester from the date and matriculation year', () => {
    expect(guessCurrentSem(2024, 4, on('2026-12-09'))).toBe('Y3S1');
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
    expect(a.currentSem).toBe('Y3S1');
    a.currentSemManual = true;
    a.matricYear = 2025;
    followDate(a, 4, on('2026-12-09'));
    expect(a.currentSem).toBe('Y3S1');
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

  it('adds past courses once, marked as assumed, and keeps what the student entered', () => {
    const a = senior();
    fillAssumedHistory(data, a);
    const assumed = a.history.filter((h) => h.assumed);
    expect(assumed.length).toBeGreaterThan(5);
    expect(a.history.find((h) => h.code === 'CS1101S')?.assumed).toBeUndefined();
    expect(new Set(a.history.map((h) => h.code)).size).toBe(a.history.length);

    // a removed course is not added back while nothing changed
    expect(a.assumedPool.map((h) => h.code)).toEqual(assumed.map((h) => h.code));
    const removed = assumed[0]!.code;
    a.history = a.history.filter((h) => h.code !== removed);
    fillAssumedHistory(data, a);
    expect(a.history.some((h) => h.code === removed)).toBe(false);
    // it stays in the pool so the student can tick it again
    expect(a.assumedPool.some((h) => h.code === removed)).toBe(true);
  });

  it('starts over when the current semester changes', () => {
    const a = senior();
    fillAssumedHistory(data, a);
    const y3 = a.history.filter((h) => h.assumed).length;
    a.currentSem = 'Y2S1';
    a.history = a.history.filter((h) => ['Y1S1', 'Y1S2', 'Y1ST'].includes(h.sem));
    fillAssumedHistory(data, a);
    const assumed = a.history.filter((h) => h.assumed);
    expect(assumed.length).toBeGreaterThan(0);
    expect(assumed.length).toBeLessThan(y3);
    expect(assumed.every((h) => h.sem.startsWith('Y1'))).toBe(true);
  });

  it('adds nothing in the first semester', () => {
    const a: WizardState = { ...senior(), currentSem: 'Y1S1', history: [] };
    fillAssumedHistory(data, a);
    expect(a.history).toEqual([]);
  });
});
