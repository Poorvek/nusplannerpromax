import type { Shot } from './feedback-store';

const MAX_WIDTH = 1600;
const QUALITY = 0.82;

/** Text that is only a grade: letter grades, S/U, target chips and GPA figures such as 4.53. */
const GRADE = /^(A\+|A-|A|B\+|B-|B|C\+|C|D\+|D|F|S|U|CS|CU|IP|W)( target)?$|^[0-5]\.\d{1,2}$/;
/** A grade or GPA inside a sentence: "Got A- · 4u", "· GPA 4.5", "Average 4.17 (about A-)". */
const GRADE_IN_TEXT = /\b(Got|Target) (A|B|C|D|F|S|U|CS|CU)(?![a-z])|\bGPA \d|\b[0-5]\.\d{2}\b/;

const ownText = (el: Element) =>
  [...el.childNodes]
    .filter((n) => n.nodeType === Node.TEXT_NODE)
    .map((n) => n.textContent ?? '')
    .join('')
    .trim();

/** Blurs grades and GPA. Runs on the copy of the page, never on the page itself. */
export function blurGrades(root: Node) {
  if (!(root instanceof Element)) return;
  for (const el of [root, ...root.querySelectorAll('*')]) {
    if (!(el instanceof HTMLElement || el instanceof SVGElement)) continue;
    const text = ownText(el);
    const value = el instanceof HTMLInputElement || el instanceof HTMLSelectElement ? el.value : '';
    const chart = /^(GPA chart|Overall GPA)/.test(el.getAttribute('aria-label') ?? '');
    if (!chart && !GRADE.test(text) && !GRADE.test(value) && !GRADE_IN_TEXT.test(text)) continue;
    // In a row of grade chips the highlighted one gives the grade away even when blurred, so hide the row.
    const chips = el.closest<HTMLElement>('[role="radiogroup"]');
    if (chips) chips.style.opacity = '0';
    // In em, so a large GPA figure is as unreadable as a small chip.
    else el.style.filter = chart ? 'blur(14px)' : 'blur(0.5em)';
  }
}

/** The sync code opens every plan and grade, so it is never in a picture, whatever the student picks. */
export function hideSecrets(root: Node) {
  if (!(root instanceof Element)) return;
  for (const el of root.querySelectorAll<HTMLElement>('[data-secret]')) el.style.opacity = '0';
}

/** Parts of the page that belong to the feedback UI itself and are left out of the picture. */
const isFeedbackUi = (n: Node) => n instanceof Element && n.closest('[data-feedback-ui]') !== null;

/** What is on screen now, with grades blurred and as it is. Only the one the student picks is ever sent. */
export async function capturePage(page: string): Promise<Shot> {
  const blurred = await captureScreen({ showGrades: false });
  return { from: 'page', page, blurred, clear: await captureScreen({ showGrades: true }) };
}

/** A JPEG of what is on screen now, without the feedback sheet. */
async function captureScreen({ showGrades }: { showGrades: boolean }): Promise<string> {
  // Loaded only when a screenshot is taken.
  const { domToCanvas } = await import('modern-screenshot');
  const width = document.documentElement.clientWidth;
  const height = window.innerHeight;
  const scrolled = window.scrollY;
  // These start at the top of the page, so their distance from there is how far they have been carried along.
  const pinned = [...document.querySelectorAll<HTMLElement>('#root nav, #root header')].filter((el) => getComputedStyle(el).position === 'sticky');
  for (const el of pinned) el.setAttribute(PINNED, String(el.getBoundingClientRect().top + scrolled));
  const canvas = await domToCanvas(document.body, {
    filter: (n) => !isFeedbackUi(n),
    width,
    height,
    style: { margin: '0', width: `${width}px`, height: `${height}px`, overflow: 'hidden' },
    onCloneNode: (clone) => {
      if (clone instanceof Element) scrollTo(clone, scrolled);
      if (!showGrades) blurGrades(clone);
      hideSecrets(clone);
    },
    backgroundColor: getComputedStyle(document.body).backgroundColor || '#ffffff',
    scale: 1,
    workerNumber: 0,
  }).finally(() => pinned.forEach((el) => el.removeAttribute(PINNED)));
  return toJpeg(canvas, 0, 0, canvas.width, canvas.height);
}

/** Marks the sidebar and top bar while the copy is made, with how far down the page they sit right now. */
const PINNED = 'data-capture-top';

/** The copy starts unscrolled: move the page up, and put what sticks to the top back where it is on screen. */
function scrollTo(clone: Element, y: number) {
  const app = clone.querySelector<HTMLElement>('#root');
  if (!app || y <= 0) return;
  app.style.marginTop = `-${y}px`;
  for (const el of app.querySelectorAll<HTMLElement>(`[${PINNED}]`)) {
    el.style.position = 'relative';
    // Not `top`: the copied styles also carry its logical twin, which would win.
    el.style.transform = `translateY(${el.getAttribute(PINNED)}px)`;
  }
}

/** Shrinks an uploaded image to a JPEG under the size limit. */
export async function shrinkImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
  bitmap.close();
  return toJpeg(canvas, 0, 0, canvas.width, canvas.height);
}

function toJpeg(source: HTMLCanvasElement, x: number, y: number, w: number, h: number): string {
  const scale = Math.min(1, MAX_WIDTH / w);
  const out = document.createElement('canvas');
  out.width = Math.round(w * scale);
  out.height = Math.round(h * scale);
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(source, x, y, w, h, 0, 0, out.width, out.height);
  return out.toDataURL('image/jpeg', QUALITY);
}
