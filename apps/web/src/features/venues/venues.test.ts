import { describe, expect, it } from 'vitest';
import data from '../../../../../config/venues.json';
import { dayBlocks, searchVenues, stopsNear, venueNote, venueOf, type VenueBook } from './venues';

const book = data as unknown as VenueBook;
const codes = Object.keys(book.venues);

describe('venues', () => {
  it('finds rooms whatever the spacing, by code first and then by name', () => {
    expect(searchVenues(codes, book, 'lt 17')[0]!.code).toBe('LT17');
    expect(searchVenues(codes, book, 'com1 0204')[0]!.code).toBe('COM1-0204');
    expect(searchVenues(codes, book, 'dance studio').map((v) => v.code)).toContain('UTSRC-DS');
    expect(searchVenues(codes, book, ' ')).toEqual([]);
    // Beside course results, only codes beginning with the search.
    expect(searchVenues(codes, book, 'seminar', 3, true)).toEqual([]);
  });

  it('puts an unlisted room at its building, and says so', () => {
    expect(venueOf(book, 'LT17')).toMatchObject({ building: false, at: [1.29361, 103.77401] });
    expect(venueOf(book, 'COM1-9999')).toMatchObject({ building: true, name: '' });
    expect(venueOf(book, 'COM1-9999').at).not.toBeNull();
    expect(venueOf(book, 'NOWHERE').at).toBeNull();
    expect(venueNote(venueOf(book, 'LT17'))).toBe('Lecture Theatre 17 · Level 1');
  });

  it('lists the nearest bus stops first, shuttles before public buses', () => {
    const [first, second] = stopsNear(book, venueOf(book, 'LT27').at!);
    expect(first).toMatchObject({ name: 'LT 27' });
    expect(first!.buses[0]).toMatch(/^[A-Z]/);
    expect(first!.metres).toBeLessThanOrEqual(second!.metres);
    expect(first!.metres).toBeLessThan(200);
  });

  it('keeps every pin on an NUS campus', () => {
    for (const code of codes) {
      const { at } = venueOf(book, code);
      if (at) expect(at[0] > 1.27 && at[0] < 1.33 && at[1] > 103.76 && at[1] < 103.86, code).toBe(true);
    }
  });

  it('fills the day with classes and the gaps between them', () => {
    const c = (startTime: string, endTime: string, moduleCode: string) => ({ startTime, endTime, moduleCode, classNo: '1', lessonType: 'Lecture', day: 'Friday', weeks: [1] });
    const info = [{ day: 'Friday', classes: [c('1200', '1400', 'B1000'), c('0900', '1100', 'A1000'), c('1000', '1200', 'C1000')] }];
    expect(dayBlocks(info, 'Friday').map((b) => `${b.start}-${b.end} ${b.item?.moduleCode ?? 'free'}`)).toEqual([
      '0800-0900 free',
      '0900-1100 A1000',
      '1000-1200 C1000',
      '1200-1400 B1000',
      '1400-2200 free',
    ]);
    expect(dayBlocks(info, 'Monday')).toEqual([{ start: '0800', end: '2200', item: null }]);
  });
});
