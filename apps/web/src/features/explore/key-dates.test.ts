import { buildSemesters, type Plan } from '@plannerpromax/domain';
import catalogue from '../../../../../config/catalogue.json';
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
      degreeId: 'nursing-bsc',
      internships: [{ id: 'i1', sem: 'Y3S2', name: 'Google', code: '', period: '', credit: '', notes: '' }],
    });
    expect(lookOutFor(p, semesters).map((l) => l.title)).toEqual(['Results for Y2 Sem 2', 'Course mapping for Y3 Sem 1', 'Apply for Google']);
  });
  it('drops internships that now have dated windows', () => {
    const p = plan({ degreeId: 'soc-cs', internships: [{ id: 'i1', sem: 'Y3S1', name: 'ATAP', code: 'CP3880', period: '', credit: '', notes: '' }] });
    expect(lookOutFor(p, semesters).map((l) => l.id)).not.toContain('intern:i1');
  });
});

describe('application windows', () => {
  const win = (list: ReturnType<typeof dates>, id: string) => list.find((d) => d.id === id);
  it('dates exchange rounds for a Sem 2 exchange', () => {
    const list = dates(plan({ degreeId: 'soc-cs', exchangeSems: ['Y3S2'] }), { showPast: true });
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
    const list = dates(plan({ degreeId: 'soc-cs', exchangeSems: ['Y4S1'] }));
    expect(win(list, 'apply:exchange2:Y4S1')).toBeUndefined();
    expect(win(list, 'apply:exchange1:Y4S1')).toMatchObject({ date: '2027-09-10', end: '2027-10-15', note: 'For Y4 Sem 1 · about' });
  });
  it('dates an ATAP internship in Sem 1 with its self-sourced deadline', () => {
    const list = dates(plan({ degreeId: 'soc-cs', internships: [{ id: 'i1', sem: 'Y3S1', name: 'Intern', code: 'CP3880', period: '', credit: '', notes: '' }] }));
    expect(win(list, 'apply:intern:i1')).toMatchObject({ date: '2027-02-04', end: '2027-05-14', title: 'ATAP applications', note: 'For Y3 Sem 1' });
    expect(win(list, 'apply:intern-self:i1')).toMatchObject({ date: '2027-05-28' });
  });
  it('names the SoC programme, and gives other faculties their own windows', () => {
    const intern = [{ id: 'i1', sem: 'Y3S1', name: 'Google', code: '', period: '', credit: '', notes: '' }];
    expect(win(dates(plan({ degreeId: 'soc-cs', internships: intern })), 'apply:intern:i1')?.title).toBe('ATAP applications');
    expect(win(dates(plan({ degreeId: 'biz-bba', internships: intern })), 'apply:intern:i1')?.title).toBe('Internship (BI) applications close');
  });
  it('hides windows that ended more than a week ago', () => {
    const p = plan({ degreeId: 'soc-cs', exchangeSems: ['Y3S2'], internships: [{ id: 'i1', sem: 'Y2S2', name: 'DTLP', code: '', period: '', credit: '', notes: '' }] });
    expect(win(dates(p), 'apply:exchange1:Y3S2')).toBeUndefined(); // ended 11 Oct 2026
    expect(win(dates(p), 'apply:exchange2:Y3S2')).toBeDefined();
    expect(win(dates(p), 'apply:intern:i1')).toBeUndefined(); // ended 13 Nov 2026
    expect(win(dates(p), 'apply:intern-self:i1')).toBeUndefined(); // 27 Nov 2026
    expect(win(dates(p, { showPast: true }), 'apply:intern:i1')).toMatchObject({ date: '2026-09-17', end: '2026-11-13', title: 'DTLP applications' });
  });
});

describe('application windows by faculty', () => {
  const intern = (sem: string, over = {}) => [{ id: 'i1', sem, name: 'Intern', code: '', period: '', credit: '', notes: '', ...over }];
  const win = (p: Plan, id: string) => dates(p, { showPast: true }).find((d) => d.id === id);
  it('closes Business Sem 1 internships on 22 May', () => {
    expect(win(plan({ degreeId: 'biz-finance', internships: intern('Y2S1') }), 'apply:intern:i1')).toMatchObject({
      date: '2026-05-22',
      title: 'Internship (BI) applications close',
      note: 'For Y2 Sem 1',
    });
    const rough = win(plan({ degreeId: 'biz-finance', internships: intern('Y3S1') }), 'apply:intern:i1');
    expect(rough).toMatchObject({ date: '2027-05-22', note: 'For Y3 Sem 1 · about' });
    expect(rough?.end).toBeUndefined();
  });
  it('gives Law one exchange round, 16 Oct to 7 Dec', () => {
    const p = plan({ degreeId: 'law-llb', exchangeSems: ['Y3S2'] });
    expect(win(p, 'apply:exchange1:Y3S2')).toMatchObject({ date: '2026-10-16', end: '2026-12-07', title: 'Exchange applications', note: 'For Y3 Sem 2' });
    expect(win(p, 'apply:exchange2:Y3S2')).toBeUndefined();
  });
  it('dates Science Round 1 from 2 to 30 Sep, also from the chs- ids', () => {
    for (const degreeId of ['fos-physics', 'chs-fos-pharmaceutical-science', 'fos-pharmacy']) {
      expect(win(plan({ degreeId, exchangeSems: ['Y3S1'] }), 'apply:exchange1:Y3S1')).toMatchObject({ date: '2026-09-02', end: '2026-09-30', note: 'For Y3 Sem 1' });
    }
  });
  it('splits CHS into Science and FASS, and sends Environmental Studies to CDE', () => {
    const r1 = (degreeId: string) => win(plan({ degreeId, exchangeSems: ['Y3S1'] }), 'apply:exchange1:Y3S1')?.date;
    expect(r1('chs-fass-history')).toBe('2026-09-05');
    expect(r1('chs-fos-bes')).toBe('2026-10-01');
    expect(r1('cde-architecture')).toBe('2026-09-01');
  });
  it('falls back to the SEP faculty, then to the general window', () => {
    expect(win(plan({ sepFaculty: 'CDE', exchangeSems: ['Y3S1'] }), 'apply:exchange1:Y3S1')?.date).toBe('2026-10-01');
    expect(win(plan({ exchangeSems: ['Y3S1'] }), 'apply:exchange1:Y3S1')).toMatchObject({ date: '2026-09-01', note: 'For Y3 Sem 1 · about' });
  });
  it('dates SIP in a special term and FASSIP as apply-by', () => {
    expect(win(plan({ degreeId: 'soc-cs', internships: intern('Y2ST') }), 'apply:intern:i1')).toMatchObject({
      date: '2027-02-04',
      end: '2027-04-16',
      title: 'SIP applications',
      note: 'For Y2 Special term · about',
    });
    expect(win(plan({ degreeId: 'fass-history', internships: intern('Y2S1') }), 'apply:intern:i1')).toMatchObject({ date: '2026-06-10', title: 'FASSIP applications close' });
  });
  it('uses the NOC window only for internships that mention NOC', () => {
    const p = (name: string) => plan({ degreeId: 'soc-cs', internships: intern('Y3S1', { name }) });
    expect(win(p('NOC Stockholm'), 'apply:intern:i1')).toMatchObject({ date: '2026-09-09', end: '2026-09-23', title: 'NOC applications' });
    expect(win(p('Google'), 'apply:intern:i1')?.title).toBe('ATAP applications');
    expect(win(plan({ degreeId: 'scale-bit', internships: intern('Y3S1', { name: 'NOC' }) }), 'apply:intern:i1')?.title).toBe('Internship applications');
  });

  const noExchange = ['scale-', 'medicine-', 'dentistry-', 'nursing-practice'];
  const degrees = (catalogue.faculties as { degrees: { id: string }[] }[]).flatMap((f) => f.degrees.map((d) => d.id));
  it.each(degrees)('%s gets dated windows or a reminder for exchange and internship', (degreeId) => {
    const p = plan({ degreeId, exchangeSems: ['Y3S2'], internships: intern('Y3S1') });
    const list = dates(p, { showPast: true });
    const looks = lookOutFor(p, semesters);
    const exchange = list.filter((d) => d.id.startsWith('apply:exchange') && d.semId === 'Y3S2');
    const exchangeNote = looks.find((l) => l.id === 'exchange:Y3S2');
    if (noExchange.some((x) => degreeId.startsWith(x))) {
      expect(exchange).toEqual([]);
      expect(exchangeNote?.hint).toBeTruthy();
    } else {
      expect(exchange.length).toBeGreaterThan(0);
      expect(exchange.every((d) => d.note?.startsWith('For Y3 Sem 2'))).toBe(true);
    }
    const intern1 = list.some((d) => d.id === 'apply:intern:i1') || looks.some((l) => l.id === 'intern:i1');
    expect(intern1).toBe(true);
  });
  it('says check with your faculty for Medicine and Dentistry exchange', () => {
    for (const degreeId of ['medicine-mbbs', 'dentistry-bds']) {
      expect(lookOutFor(plan({ degreeId, exchangeSems: ['Y3S1'] }), semesters).map((l) => [l.title, l.hint])).toEqual([['Exchange for Y3 Sem 1', 'Check with your faculty']]);
    }
    expect(lookOutFor(plan({ degreeId: 'scale-bit', exchangeSems: ['Y3S1'] }), semesters).find((l) => l.id === 'exchange:Y3S1')?.hint).toBe('Exchange is for full-time students');
  });
});

describe('results and S/U dates', () => {
  it('lists results day, the S/U window and CourseReg results', () => {
    const list = dates(plan());
    expect(list.find((d) => d.id === 'results:Y2S1')).toMatchObject({ date: '2026-12-22', kind: 'results' });
    expect(list.find((d) => d.id === 'su:Y2S1')).toMatchObject({ date: '2026-12-22', end: '2026-12-24T18:00' });
    expect(list.find((d) => d.id === 'coursereg-results:Y2S2:1')?.date).toBe('2027-01-04T09:00');
    expect(list.find((d) => d.id === 'drop-w:Y2S2')?.date).toBe('2027-01-24');
  });
  it('leaves both out for faculties NUS leaves out', () => {
    for (const degreeId of ['medicine-mbbs', 'dentistry-bds', 'law-llb']) {
      expect(dates(plan({ degreeId })).filter((d) => /^(results|su):/.test(d.id))).toEqual([]);
      expect(lookOutFor(plan({ degreeId }), semesters).some((l) => l.id.startsWith('results:'))).toBe(false);
    }
  });
});

describe('nextKeyDate', () => {
  it('skips holidays and finds the next item', () => {
    expect(nextKeyDate(plan(), semesters, now)).toMatchObject({ title: 'Exam results released', inDays: 13 });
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
    expect(items.find((l) => l.id === 'coursereg:Y3S1')).toMatchObject({ title: 'CourseReg for Y3 Sem 1', hint: 'NUS posts the dates by end May' });
  });
});
