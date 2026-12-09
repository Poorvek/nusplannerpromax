import { describe, expect, it } from 'vitest';
import { daysOf } from './key-dates-calendar';

describe('calendar days', () => {
  const days = daysOf([
    { id: 'r', date: '2027-02-21', end: '2027-03-01', title: 'Recess week', kind: 'break' },
    { id: 't', date: '2027-01-11', end: '2027-04-17', title: 'Sem 2 runs', kind: 'classes' },
    { id: 'c', date: '2026-12-29T09:00', end: '2026-12-30T12:00', title: 'Select Courses, Round 1', kind: 'coursereg' },
  ]);

  it('tints every day of a break', () => {
    expect(days.get('2027-02-25')?.tint).toBe('break');
    expect(days.get('2027-02-25')?.dots).toEqual([]);
  });

  it('marks only the first day of a whole term', () => {
    expect(days.get('2027-01-11')?.dots).toEqual(['classes']);
    expect(days.get('2027-01-12')).toBeUndefined();
  });

  it('dots each day of a short event', () => {
    expect(days.get('2026-12-29')?.dots).toEqual(['coursereg']);
    expect(days.get('2026-12-30')?.events.map((e) => e.id)).toEqual(['c']);
  });
});

describe('long windows', () => {
  it('marks only the first and last day', () => {
    const days = daysOf([{ id: 'a', date: '2026-12-28T09:00', end: '2027-01-18T17:00', title: 'Academic Plan Declaration', kind: 'coursereg' }]);
    expect([...days.keys()]).toEqual(['2026-12-28', '2027-01-18']);
  });
});
