import { abbreviate, formatWeeks } from '@plannerpromax/nusmods';
import { saveFile } from '@/lib/ics';
import { assignLanes, DAYS, hourRange, timeSpan, type Layout } from './layout';
import type { GridLesson } from './timetable-grid';

export interface ExportExam {
  code: string;
  title: string;
  colour: string;
  /** ISO date and length in minutes. */
  date: string;
  duration: number;
  clash: boolean;
}

export interface ExportPage {
  title: string;
  subtitle: string;
  layout: Layout;
  paper: Paper;
  /** Only the classes the student has, not the ones on offer. */
  lessons: GridLesson[];
  clashing: Set<unknown>;
  exams: ExportExam[];
}

type Ctx = CanvasRenderingContext2D;
export type ExportKind = 'PNG' | 'PDF';

// A4 at 96 dots an inch, drawn at three times the size so it prints sharply.
const A4 = [794, 1123] as const;
const SCALE = 3;
const PAD = 40;
const TOP = 88; // title
const EXAM_ROW = 31;
const DAY_NAMES = 24;
const HOURS = 38; // vertical: hour labels
const DAY_LABELS = 44; // horizontal: day labels
/** The app's own light and dark colours. `tint` is how strong a class's colour is, and `swatch` how much of it is kept in the exam list. */
const PAPERS = {
  light: { paper: '#ffffff', ink: '#18181b', muted: '#5f5f66', line: '#e4e4df', bad: '#b42318', onLesson: '#111113', tint: 0.36, swatch: 1 },
  dark: { paper: '#1c1c1f', ink: '#fafafa', muted: '#b6b6bc', line: '#303035', bad: '#ff9a90', onLesson: '#ffffff', tint: 0.5, swatch: 0.55 },
} as const;
export type Paper = keyof typeof PAPERS;
type Colours = (typeof PAPERS)[Paper];
const FONT = "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif";

/** Where everything goes. One A4 page, made longer only when a very full week would not be readable. */
export function measure({ layout, lessons, exams }: ExportPage) {
  const { firstHour, hours: withSpare } = hourRange(lessons);
  // The screen keeps a spare hour after the last class; the page does not need it.
  const hours = lessons.length ? withSpare.slice(0, -1) : withSpare;
  const days = DAYS.filter((d, i) => i < 5 || lessons.some((p) => p.day === d)).map((day) => ({ day, ...assignLanes(lessons.filter((p) => p.day === day)) }));
  const [width, a4Height] = layout === 'vertical' ? A4 : [A4[1], A4[0]];
  const examsHeight = 54 + Math.max(1, exams.length) * EXAM_ROW;
  const lanes = days.reduce((n, d) => n + d.lanes, 0);
  const least = layout === 'vertical' ? hours.length * 46 : lanes * 56;
  const gridTop = TOP + DAY_NAMES;
  const gridHeight = Math.max(least, a4Height - gridTop - examsHeight - PAD);
  return { firstHour, hours, days, lanes, width, height: gridTop + gridHeight + examsHeight + PAD, gridTop, gridHeight };
}

const font = (ctx: Ctx, size: number, weight = 400) => (ctx.font = `${weight} ${size}px ${FONT}`);

/** One line of text, cut with an ellipsis when there is no room. */
function text(ctx: Ctx, value: string, x: number, y: number, room = Infinity) {
  let shown = value;
  while (shown && ctx.measureText(shown).width > room) shown = `${shown.replace(/…$/, '').slice(0, -1).trimEnd()}…`;
  if (shown !== '…') ctx.fillText(shown, x, y);
}

function line(ctx: Ctx, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

/** The same block as on screen: a tint of the course's colour, with the full colour down the side and along the bottom. */
function lesson(ctx: Ctx, c: Colours, p: GridLesson, clash: boolean, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.clip();
  // The page first, so the hour lines do not show through the tint.
  ctx.fillStyle = c.paper;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = p.colour;
  ctx.globalAlpha = c.tint;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1;
  ctx.fillRect(x, y, 3, h);
  ctx.fillRect(x, y + h - 3, w, 3);
  ctx.fillStyle = c.onLesson;
  const lines = [`${p.code}${p.ta ? ' (TA)' : ''}`, `${abbreviate(p.lessonType)} [${p.classNo}]`, p.venue, formatWeeks(p.weeks)].filter(Boolean);
  lines.slice(0, Math.max(1, Math.floor((h - 7) / 14))).forEach((value, i) => {
    font(ctx, i ? 11 : 12, i ? 400 : 700);
    text(ctx, value, x + 8, y + 15 + i * 14, w - 11);
  });
  ctx.restore();
  if (!clash) return;
  ctx.strokeStyle = c.bad;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.stroke();
}

/** "Tue 27 Apr" and "09:00 – 11:00", in Singapore time. */
function examTime({ date, duration }: ExportExam) {
  const at = new Date(date);
  const show = (d: Date, options: Intl.DateTimeFormatOptions) => d.toLocaleString('en-SG', { timeZone: 'Asia/Singapore', ...options });
  const clock = (d: Date) => show(d, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return [show(at, { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', ''), `${clock(at)} – ${clock(new Date(at.getTime() + duration * 60_000))}`] as const;
}

export function drawTimetable(ctx: Ctx, page: ExportPage) {
  const { firstHour, hours, days, lanes, width, height, gridTop, gridHeight } = measure(page);
  const right = width - PAD;
  const c = PAPERS[page.paper];
  ctx.fillStyle = c.paper;
  ctx.fillRect(0, 0, width, height);
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = c.ink;
  font(ctx, 25, 700);
  text(ctx, page.title, PAD, 60);
  ctx.fillStyle = c.muted;
  ctx.textAlign = 'right';
  font(ctx, 14);
  text(ctx, page.subtitle, right, 60);

  const label = (h: number) => `${String(h).padStart(2, '0')}:00`;
  ctx.strokeStyle = c.line;
  ctx.lineWidth = 1;
  if (page.layout === 'vertical') {
    const left = PAD + HOURS;
    const hour = gridHeight / hours.length;
    const column = (right - left) / days.length;
    hours.forEach((h, i) => {
      ctx.fillStyle = c.muted;
      ctx.textAlign = 'right';
      font(ctx, 11);
      text(ctx, label(h), left - 7, gridTop + i * hour + 4);
      line(ctx, left, gridTop + i * hour, right, gridTop + i * hour);
    });
    days.forEach(({ day, placed, lanes: n }, i) => {
      const x = left + i * column;
      ctx.fillStyle = c.ink;
      ctx.textAlign = 'center';
      font(ctx, 13, 600);
      text(ctx, day, x + column / 2, gridTop - 9);
      ctx.strokeStyle = c.line;
      ctx.lineWidth = 1;
      line(ctx, x, gridTop, x, gridTop + gridHeight);
      ctx.textAlign = 'left';
      for (const { item, lane } of placed) {
        const { from, length } = timeSpan(item, firstHour);
        lesson(ctx, c, item, page.clashing.has(item), x + (lane * column) / n + 2, gridTop + from * hour + 1, column / n - 4, length * hour - 2);
      }
    });
  } else {
    const left = PAD + DAY_LABELS;
    const hour = (right - left) / hours.length;
    const row = gridHeight / lanes;
    hours.forEach((h, i) => {
      ctx.fillStyle = c.muted;
      ctx.textAlign = 'center';
      font(ctx, 11);
      text(ctx, label(h), left + i * hour, gridTop - 8);
      line(ctx, left + i * hour, gridTop, left + i * hour, gridTop + gridHeight);
    });
    let y = gridTop;
    for (const { day, placed, lanes: n } of days) {
      ctx.fillStyle = c.ink;
      ctx.textAlign = 'left';
      font(ctx, 13, 600);
      text(ctx, day.slice(0, 3), PAD, y + (n * row) / 2 + 4);
      ctx.strokeStyle = c.line;
      ctx.lineWidth = 1;
      line(ctx, PAD, y, right, y);
      for (const { item, lane } of placed) {
        const { from, length } = timeSpan(item, firstHour);
        lesson(ctx, c, item, page.clashing.has(item), left + from * hour + 1, y + lane * row + 2, length * hour - 2, row - 4);
      }
      y += n * row;
    }
  }

  let y = gridTop + gridHeight + 38;
  ctx.textAlign = 'left';
  ctx.fillStyle = c.ink;
  font(ctx, 16, 700);
  text(ctx, 'Exams', PAD, y);
  y += 12;
  ctx.strokeStyle = c.line;
  ctx.lineWidth = 1;
  line(ctx, PAD, y, right, y);
  if (page.exams.length === 0) {
    ctx.fillStyle = c.muted;
    font(ctx, 13);
    text(ctx, 'No exam dates listed for these courses.', PAD, y + 20);
  }
  for (const e of page.exams) {
    const base = y + 20;
    const [day, time] = examTime(e);
    ctx.beginPath();
    ctx.roundRect(PAD, base - 9, 10, 10, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.fillStyle = e.colour;
    ctx.globalAlpha = c.swatch;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
    ctx.fillStyle = e.clash ? c.bad : c.ink;
    font(ctx, 13.5, 700);
    text(ctx, e.code, PAD + 22, base, 90);
    ctx.fillStyle = e.clash ? c.bad : c.muted;
    font(ctx, 13.5);
    text(ctx, e.clash ? `${e.title} (clash)` : e.title, PAD + 118, base, right - 230 - (PAD + 118));
    ctx.fillStyle = e.clash ? c.bad : c.ink;
    ctx.textAlign = 'right';
    text(ctx, day, right - 116, base);
    text(ctx, time, right, base);
    y += EXAM_ROW;
    line(ctx, PAD, y, right, y);
  }
}

/** A one-page A4 PDF holding the picture, centred and as large as fits, with the page's colour around it. */
export function pdfOf(jpeg: Uint8Array<ArrayBuffer>, width: number, height: number, paper: Paper): Blob {
  const [pageW, pageH] = width > height ? [841.89, 595.28] : [595.28, 841.89];
  const fit = Math.min(pageW / width, pageH / height);
  const [w, h] = [width * fit, height * fit];
  const fill = [1, 3, 5].map((i) => (parseInt(PAPERS[paper].paper.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
  const content = `${fill} rg 0 0 ${pageW} ${pageH} re f q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${((pageW - w) / 2).toFixed(2)} ${((pageH - h) / 2).toFixed(2)} cm /Im0 Do Q`;
  const parts: (string | Uint8Array<ArrayBuffer>)[] = [];
  const offsets: number[] = [];
  let length = 0;
  // Everything but the picture is plain ASCII, so characters and bytes match.
  const add = (part: string | Uint8Array<ArrayBuffer>) => {
    parts.push(part);
    length += part.length;
  };
  const object = (...body: (string | Uint8Array<ArrayBuffer>)[]) => {
    offsets.push(length);
    add(`${offsets.length} 0 obj\n`);
    body.forEach(add);
    add('\nendobj\n');
  };
  add('%PDF-1.4\n');
  object('<< /Type /Catalog /Pages 2 0 R >>');
  object('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  object(
    `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
    jpeg,
    '\nendstream',
  );
  object(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  const xref = length;
  add(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
  add(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}

/** Draws the page on this device and downloads it. Nothing is sent anywhere. */
export async function saveTimetable(kind: ExportKind, page: ExportPage, name: string) {
  const { width, height } = measure(page);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * SCALE);
  canvas.height = Math.round(height * SCALE);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot draw the timetable.');
  ctx.scale(SCALE, SCALE);
  drawTimetable(ctx, page);
  const picture = await new Promise<Blob | null>((done) => canvas.toBlob(done, kind === 'PNG' ? 'image/png' : 'image/jpeg', 0.95));
  if (!picture) throw new Error('This browser could not make the file.');
  const file = kind === 'PNG' ? picture : pdfOf(new Uint8Array(await picture.arrayBuffer()), canvas.width, canvas.height, page.paper);
  saveFile(file, `${name}.${kind.toLowerCase()}`);
}
