import { buildSemesters, type Plan } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { academicCalendar } from '@/lib/academic-calendar';
import { keyDates, keyDatesToIcs, lookOutFor, nextKeyDate } from './key-dates';

// Matriculated 2025, so Y2S1 is AY2026/27 Sem 1.
const semesters = buildSemesters(2025);
const now = new Date('2026-12-09T04:00:00Z');
const plan = (over: Partial<Plan> = {}) => ({ currentSem: 'Y2S1', exchangeSems: [], exchangeHosts: {}, internships: [], tasks: [], modules: [], ...over }) as unknown as Plan;
const dates = (p: Plan, opts = {}) => keyDates(p, semesters, academicCalendar, { now, ...opts });

describe('keyDates', () => {
  it('lists upcoming CourseReg rounds and classes start', () => {
    const list = dates(plan());
    const round = list.find((d) => d.title === 'Select Courses, Round 1');
    expect(round).toMatchObject({ kind: 'coursereg', date: '2026-12-29T09:00', end: '2026-12-30T12:00', semId: 'Y2S2' });
    expect(list.find((d) => d.id === 'start:Y2S2')?.date).toBe('2027-01-11');
    expect(list.find((d) => d.id === 'drop:Y2S2')?.title).toBe('Drop without an F: by 28 Feb');
  });
  it('is sorted by date', () => {
    const list = dates(plan());
    expect([...list].sort((a, b) => a.date.localeCompare(b.date))).toEqual(list);
  });
  it('hides what ended more than a week ago, unless asked', () => {
    expect(dates(plan()).find((d) => d.id === 'recess:Y2S1')).toBeUndefined();
    expect(dates(plan()).find((d) => d.id === 'exams:Y2S1')).toBeDefined(); // ended 4 days ago
    expect(dates(plan(), { showPast: true }).find((d) => d.id === 'recess:Y2S1')).toBeDefined();
  });
  it('skips exchange semesters', () => {
    const list = dates(plan({ exchangeSems: ['Y2S2'] }));
    expect(list.some((d) => d.semId === 'Y2S2')).toBe(false);
    expect(list.some((d) => d.title === 'Select Courses, Round 1')).toBe(false);
  });
  it('adds own exams in Singapore time and own tasks', () => {
    const list = dates(plan({ tasks: [{ id: 't1', title: 'Submit form', date: '2026-12-15', sem: null, done: false }] }), {
      exams: [{ code: 'CS2040S', date: '2026-12-21T05:00:00Z' }],
    });
    expect(list.find((d) => d.id === 'exam:CS2040S')).toMatchObject({ date: '2026-12-21T13:00', kind: 'exams' });
    expect(list.find((d) => d.id === 't1')?.kind).toBe('mine');
  });
  it('keeps term holidays only', () => {
    const list = dates(plan());
    expect(list.some((d) => d.title === 'Chinese New Year')).toBe(true);
    expect(list.some((d) => d.title === 'Hari Raya Haji')).toBe(false); // in the vacation, special term not planned
  });
});

describe('lookOutFor', () => {
  it('adds exchange and internship reminders without dates', () => {
    const p = plan({
      exchangeSems: ['Y3S1', 'Y1S1'],
      exchangeHosts: { Y3S1: 'ETH Zurich' },
      internships: [{ id: 'i1', sem: 'Y3S2', name: 'Google', code: '', period: '', credit: '', notes: '' }],
    });
    expect(lookOutFor(p, semesters).map((l) => l.title)).toEqual(['Course mapping for Y3 Sem 1', 'Apply for Google']);
  });
  it('drops internships that now have dated windows', () => {
    const p = plan({ degreeId: 'soc-cs', internships: [{ id: 'i1', sem: 'Y3S1', name: 'ATAP', code: 'CP3880', period: '', credit: '', notes: '' }] });
    expect(lookOutFor(p, semesters).map((l) => l.id)).not.toContain('intern:i1');
  });
});

describe('application windows', () => {
  const win = (list: ReturnType<typeof dates>, id: string) => list.find((d) => d.id === id);
  it('dates exchange rounds for a Sem 2 exchange', () => {
    const list = dates(plan({ exchangeSems: ['Y3S2'] }), { showPast: true });
    expect(win(list, 'apply:exchange1:Y3S2')).toMatchObject({
      date: '2026-09-10',
      end: '2026-10-11',
      title: 'Exchange applications (Round 1)',
      note: 'For Y3 Sem 2',
      kind: 'deadline',
    });
    expect(win(list, 'apply:exchange2:Y3S2')).toMatchObject({ date: '2027-03-08', end: '2027-04-11', note: 'For Y3 Sem 2 · about' });
  });
  it('has no Round 2 for a Sem 1 exchange, and marks rule-based dates as about', () => {
    const list = dates(plan({ exchangeSems: ['Y4S1'] }));
    expect(win(list, 'apply:exchange2:Y4S1')).toBeUndefined();
    expect(win(list, 'apply:exchange1:Y4S1')).toMatchObject({ date: '2027-09-10', end: '2027-10-15', note: 'For Y4 Sem 1 · about' });
  });
  it('dates an ATAP internship in Sem 1 with its self-sourced deadline', () => {
    const list = dates(plan({ internships: [{ id: 'i1', sem: 'Y3S1', name: 'Intern', code: 'CP3880', period: '', credit: '', notes: '' }] }));
    expect(win(list, 'apply:intern:i1')).toMatchObject({ date: '2027-02-04', end: '2027-05-14', title: 'ATAP applications', note: 'For Y3 Sem 1' });
    expect(win(list, 'apply:intern-self:i1')).toMatchObject({ date: '2027-05-28' });
  });
  it('uses the ATAP/DTLP cycle label for SoC plans, and skips other faculties', () => {
    const intern = [{ id: 'i1', sem: 'Y3S1', name: 'Google', code: '', period: '', credit: '', notes: '' }];
    expect(win(dates(plan({ degreeId: 'soc-cs', internships: intern })), 'apply:intern:i1')?.title).toBe('Internship applications (ATAP/DTLP cycle)');
    expect(win(dates(plan({ degreeId: 'biz-bba', internships: intern })), 'apply:intern:i1')).toBeUndefined();
  });
  it('hides windows that ended more than a week ago', () => {
    const p = plan({ exchangeSems: ['Y3S2'], internships: [{ id: 'i1', sem: 'Y2S2', name: 'DTLP', code: '', period: '', credit: '', notes: '' }] });
    expect(win(dates(p), 'apply:exchange1:Y3S2')).toBeUndefined(); // ended 11 Oct 2026
    expect(win(dates(p), 'apply:exchange2:Y3S2')).toBeDefined();
    expect(win(dates(p), 'apply:intern:i1')).toBeUndefined(); // ended 13 Nov 2026
    expect(win(dates(p), 'apply:intern-self:i1')).toBeUndefined(); // 27 Nov 2026
    expect(win(dates(p, { showPast: true }), 'apply:intern:i1')).toMatchObject({ date: '2026-09-17', end: '2026-11-13', title: 'DTLP applications' });
  });
});

describe('nextKeyDate', () => {
  it('skips holidays and finds the next item', () => {
    expect(nextKeyDate(plan(), semesters, now)).toMatchObject({ title: 'Academic Plan Declaration', inDays: 19 });
  });
});

describe('keyDatesToIcs', () => {
  it('writes all-day and timed events', () => {
    const ics = keyDatesToIcs(
      dates(plan()).filter((d) => d.id === 'start:Y2S2' || d.id === 'coursereg:Y2S2:1'),
      'Plan',
      now,
    );
    expect(ics).toContain('DTSTART;VALUE=DATE:20270111');
    expect(ics).toContain('DTSTART:20261229T010000Z');
  });
});

describe('CourseReg not yet published', () => {
  it('says when NUS posts the next CourseReg schedule', () => {
    const p = { ...plan(), currentSem: 'Y2S2', exchangeSems: [], internships: [] } as never;
    const items = lookOutFor(p, semesters);
    expect(items[0]).toMatchObject({ title: 'CourseReg for Y3 Sem 1', hint: 'NUS posts the dates by end May' });
  });
});
