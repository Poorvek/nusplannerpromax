import { describe, expect, it } from 'vitest';
import type { GridLesson } from './timetable-grid';
import { drawTimetable, measure, pdfOf, type ExportPage } from './timetable-export';

const lesson = (over: Partial<GridLesson> = {}): GridLesson => ({
  code: 'CS1010',
  lessonType: 'Lecture',
  classNo: '1',
  day: 'Monday',
  startTime: '1000',
  endTime: '1200',
  venue: 'LT1',
  weeks: [1, 2, 3],
  colour: '#2b75c4',
  selected: true,
  options: 1,
  ...over,
});
const page = (over: Partial<ExportPage> = {}): ExportPage => ({
  title: 'Y1 Sem 1 timetable',
  subtitle: 'AY2025/26 Sem 1',
  layout: 'vertical',
  paper: 'light',
  lessons: [lesson()],
  clashing: new Set(),
  exams: [{ code: 'ST2334', title: 'Probability and Statistics', colour: '#92091b', date: '2025-11-24T01:00:00.000Z', duration: 120, clash: false }],
  ...over,
});

/** Records the words drawn and where. Every character is 6 wide. */
function draw(p: ExportPage) {
  const words: { text: string; x: number; y: number }[] = [];
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (t, key: string) =>
      key === 'measureText'
        ? (s: string) => ({ width: s.length * 6 })
        : key === 'fillText'
          ? (text: string, x: number, y: number) => words.push({ text, x, y })
          : (t[key] ?? (() => undefined)),
    set: (t, key: string, value) => ((t[key] = value), true),
  });
  drawTimetable(ctx as unknown as CanvasRenderingContext2D, p);
  return words;
}

describe('timetable export', () => {
  it.each(['vertical', 'horizontal'] as const)('puts the classes above the exams, in Singapore time (%s)', (layout) => {
    const words = draw(page({ layout }));
    const y = (text: string) => words.find((w) => w.text === text)?.y ?? NaN;
    for (const text of ['Y1 Sem 1 timetable', 'AY2025/26 Sem 1', 'CS1010', 'LEC [1]', 'LT1', 'Weeks 1–3']) expect(y(text)).toBeLessThan(y('Exams'));
    for (const text of ['ST2334', 'Probability and Statistics', 'Mon 24 Nov', '09:00 – 11:00']) expect(y(text)).toBeGreaterThan(y('Exams'));
  });

  it('is one A4 page, upright or sideways, and only grows for a very full week', () => {
    expect(measure(page())).toMatchObject({ width: 794, height: 1123 });
    expect(measure(page({ layout: 'horizontal' }))).toMatchObject({ width: 1123, height: 794 });
    const full = Array.from({ length: 12 }, () => lesson());
    expect(measure(page({ layout: 'horizontal', lessons: full })).height).toBeGreaterThan(794);
  });

  it('shows Saturday only when there is a class, and marks taught classes and clashes', () => {
    expect(draw(page()).some((w) => w.text === 'Saturday')).toBe(false);
    const words = draw(page({ lessons: [lesson({ day: 'Saturday', ta: true })], exams: [{ ...page().exams[0]!, clash: true }] })).map((w) => w.text);
    expect(words).toEqual(expect.arrayContaining(['Saturday', 'CS1010 (TA)', 'Probability and Statistics (clash)']));
  });

  it.each([
    ['light', '#ffffff', '#fafafa'],
    ['dark', '#1c1c1f', '#18181b'],
  ] as const)('draws on a %s page with its own text colours', (paper, background, otherInk) => {
    const fills: unknown[] = [];
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (t, key: string) => (key === 'measureText' ? () => ({ width: 6 }) : (t[key] ?? (() => undefined))),
      set: (t, key: string, value) => (key === 'fillStyle' && fills.push(value), (t[key] = value), true),
    });
    drawTimetable(ctx as unknown as CanvasRenderingContext2D, page({ paper }));
    expect(fills[0]).toBe(background);
    expect(fills).not.toContain(otherInk);
  });

  it('says so when no course has an exam date', () => {
    expect(draw(page({ exams: [] })).map((w) => w.text)).toContain('No exam dates listed for these courses.');
  });

  it('writes a PDF whose index points at each object', async () => {
    const bytes = await new Promise<string>((done) => {
      const reader = new FileReader();
      reader.onload = () => done(reader.result as string);
      reader.readAsBinaryString(pdfOf(new Uint8Array([255, 216, 0, 200, 255, 217]), 2382, 3369, 'dark'));
    });
    expect(bytes).toContain('0.110 0.110 0.122 rg'); // the page around the picture is dark too
    const offsets = [...bytes.matchAll(/^(\d{10}) 00000 n/gm)].map((m) => Number(m[1]));
    expect(offsets).toHaveLength(5);
    offsets.forEach((at, i) => expect(bytes.slice(at).startsWith(`${i + 1} 0 obj`)).toBe(true));
    expect(bytes.slice(Number(/startxref\n(\d+)/.exec(bytes)![1])).startsWith('xref')).toBe(true);
  });
});
