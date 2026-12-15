import { domToCanvas } from 'modern-screenshot';

const MAX_WIDTH = 1600;
const QUALITY = 0.82;

/** Grade-like text: letter grades, S/U, target chips and GPA figures such as 4.53. */
const GRADE = /^(A\+|A-|A|B\+|B-|B|C\+|C|D\+|D|F|S|U|CS|CU|IP|W)( target)?$|^[0-5]\.\d{1,2}$/;

/** Blurs every element whose own text is a grade. Runs on the copy of the page, never on the page itself. */
export function blurGrades(root: Node) {
  if (!(root instanceof Element)) return;
  for (const el of [root, ...root.querySelectorAll('*')]) {
    if (!(el instanceof HTMLElement || el instanceof SVGElement)) continue;
    const own = [...el.childNodes]
      .filter((n) => n.nodeType === Node.TEXT_NODE)
      .map((n) => n.textContent ?? '')
      .join('')
      .trim();
    if (own && GRADE.test(own)) el.style.filter = 'blur(5px)';
  }
}

/** Parts of the page that belong to the feedback UI itself and are left out of the picture. */
const isFeedbackUi = (n: Node) => n instanceof Element && n.closest('[data-feedback-ui]') !== null;

/** A JPEG of what is on screen now, without the feedback sheet. Grades are blurred unless asked not to. */
export async function captureScreen({ showGrades }: { showGrades: boolean }): Promise<string> {
  const page = await domToCanvas(document.body, {
    filter: (n) => !isFeedbackUi(n),
    onCloneNode: showGrades ? null : blurGrades,
    backgroundColor: getComputedStyle(document.body).backgroundColor || '#ffffff',
    scale: 1,
    workerNumber: 0,
  });
  // The whole page is drawn; keep only the part in view.
  const top = Math.min(window.scrollY, Math.max(0, page.height - window.innerHeight));
  return toJpeg(page, 0, top, Math.min(page.width, window.innerWidth), Math.min(page.height, window.innerHeight));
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
