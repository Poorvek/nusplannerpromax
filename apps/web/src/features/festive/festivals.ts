export type FestivalId = 'christmas' | 'newYear' | 'chineseNewYear' | 'hariRayaPuasa' | 'nationalDay' | 'deepavali';

/** `festival` is null on days that get a greeting but no decorations. */
export interface Festive {
  festival: FestivalId | null;
  greeting: string;
}

/** Same dates every year, as mm-dd. Decorations run from a week before to two days after. */
const FIXED: { from: string; to: string; festival: FestivalId | null; greeting: string }[] = [
  { from: '12-18', to: '12-27', festival: 'christmas', greeting: 'Merry Christmas' },
  { from: '05-01', to: '05-01', festival: null, greeting: 'Happy Labour Day' },
  { from: '08-02', to: '08-11', festival: 'nationalDay', greeting: 'Happy National Day' },
];

/**
 * Days that move each year, decorated for the same stretch. Chinese New Year counts from its second day.
 * From MOM's public holiday list (data.gov.sg). Add each new year when it is published; a missing year shows nothing.
 * Good Friday is left out on purpose: it is a solemn day.
 */
const MOVING: { from: string; to: string; festival: FestivalId | null; greeting: string }[] = [
  { from: '2027-01-30', to: '2027-02-09', festival: 'chineseNewYear', greeting: 'Happy Chinese New Year' },
  { from: '2027-03-03', to: '2027-03-12', festival: 'hariRayaPuasa', greeting: 'Selamat Hari Raya' },
  { from: '2027-05-17', to: '2027-05-17', festival: null, greeting: 'Selamat Hari Raya Haji' },
  { from: '2027-05-20', to: '2027-05-20', festival: null, greeting: 'Happy Vesak Day' },
  { from: '2027-10-21', to: '2027-10-30', festival: 'deepavali', greeting: 'Happy Deepavali' },
];

/** What Singapore is celebrating at this moment, by Singapore's date wherever the student is. */
export function festiveOn(now: Date): Festive | null {
  const today = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Singapore' });
  const year = Number(today.slice(0, 4));
  const day = today.slice(5);
  // New Year's week overlaps Christmas, so it takes over once Christmas ends.
  if (day >= '12-28' || day <= '01-03') return { festival: 'newYear', greeting: `Happy ${day >= '12-28' ? year + 1 : year}` };
  const hit = FIXED.find((f) => day >= f.from && day <= f.to) ?? MOVING.find((f) => today >= f.from && today <= f.to);
  return hit ? { festival: hit.festival, greeting: hit.greeting } : null;
}
