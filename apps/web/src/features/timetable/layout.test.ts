import { describe, expect, it } from 'vitest';
import { hourRange } from './layout';

const at = (startTime: string, endTime: string) => ({ code: 'X', day: 'Monday', startTime, endTime, lessonType: 'Lecture', classNo: '1', venue: '', weeks: [1] }) as never;

describe('hourRange', () => {
  it('runs from the first class to an hour after the last', () => {
    expect(hourRange([at('1000', '1200'), at('1600', '1800')])).toEqual({ firstHour: 10, hours: [10, 11, 12, 13, 14, 15, 16, 17, 18] });
  });
  it('rounds out to whole hours', () => {
    expect(hourRange([at('0930', '1045')])).toEqual({ firstHour: 9, hours: [9, 10, 11] });
  });
  it('shows a working day when there are no classes', () => {
    expect(hourRange([]).firstHour).toBe(8);
    expect(hourRange([]).hours).toHaveLength(10);
  });
});
