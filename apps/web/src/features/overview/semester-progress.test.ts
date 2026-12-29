import { buildSemesters } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { nearby, semesterProgress, type OwnExam } from './semester-progress';

const semesters = buildSemesters(2026);
const sem2 = semesters.find((s) => s.id === 'Y1S2')!;
const at = (iso: string) => new Date(`${iso}T09:00:00+08:00`);
const exam = (code: string, date: string): OwnExam => ({ code, date: `${date}+08:00`, duration: 120, colour: '#0000a8' });
const exams = [exam('CS2109S', '2027-04-26T09:00'), exam('MA2001', '2027-04-29T13:00')];
const read = (iso: string, mine = exams) => {
  const p = semesterProgress(sem2, mine, at(iso))!;
  return [p.label, p.term, p.toGo];
};

describe('semesterProgress', () => {
  it('names where the semester stands on any day', () => {
    expect(read('2026-12-29')).toEqual(['Vacation, week 4', 'AY26/27 Sem 1', 'Sem 2 starts in 13 days']);
    expect(read('2027-02-15')).toEqual(['Week 6', 'AY26/27 Sem 2', '73 days to your last exam']);
    expect(read('2027-02-24')[0]).toBe('Recess week');
    expect(read('2027-03-01')[0]).toBe('Week 7');
    expect(read('2027-04-20')[0]).toBe('Reading week');
    expect(read('2027-04-28').slice(0, 3)).toEqual(['Exams', 'AY26/27 Sem 2', '1 day to your last exam']);
    expect(read('2027-04-29')[2]).toBe('Last exam today');
    expect(read('2027-05-04')[2]).toBe('Semester done');
    expect(read('2027-05-20')).toEqual(['Vacation, week 2', 'AY26/27 Sem 2', 'Sem 1 starts in 81 days']);
  });

  it('ends at the last exam of the student, or of NUS when no exam is listed', () => {
    expect(read('2027-02-15', [])[2]).toBe('82 days to the end of exams');
    expect(
      semesterProgress(sem2, exams, at('2027-02-15'))!
        .marks.filter((m) => m.kind === 'exam')
        .map((m) => m.title),
    ).toEqual(['CS2109S exam', 'MA2001 exam']);
  });

  it('says so when the plan is still on a semester that is over', () => {
    const sem1 = semesters.find((s) => s.id === 'Y1S1')!;
    const p = semesterProgress(sem1, [], at('2027-01-13'))!;
    expect([p.label, p.term, p.outdated]).toEqual(['AY26/27 Sem 1 is over', 'Sem 2 is on', true]);
    expect(semesterProgress(sem1, [], at('2026-12-29'))!.label).toBe('Vacation, week 4');
    // Set ahead of time, the semester simply hasn't started.
    expect(semesterProgress(sem2, [], at('2026-10-14'))!.label).toBe('Not started yet');
  });

  it('is null without published dates', () => {
    expect(semesterProgress(buildSemesters(2020)[0]!, [], at('2020-09-01'))).toBeNull();
  });

  it('lists everything beside a mark, and everything inside a band', () => {
    const { marks } = semesterProgress(sem2, exams, at('2027-02-15'))!;
    const titles = (title: string, scale = 4) =>
      nearby(
        marks,
        marks.find((m) => m.title === title)!,
        (d) => d * scale,
      ).map((m) => m.title);
    expect(titles('Hari Raya Puasa')).toEqual(['Hari Raya Puasa', 'NUS Well-Being Day']);
    expect(titles('Exams')).toEqual(['Exams', 'CS2109S exam', 'MA2001 exam']);
    // Pointing at an exam names the period it is in, and its neighbours.
    expect(titles('CS2109S exam')).toEqual(['Exams', 'CS2109S exam', 'MA2001 exam']);
    expect(titles('CS2109S exam', 40)).toEqual(['Exams', 'CS2109S exam']);
  });
});
