import { newId } from './utils';

/** Anonymous visit counts for the private inbox. Sends the page, setup step and faculty; never courses, grades or names. */
const VISIT_KEY = 'plannerpromax:visit';
/** Set on devices that open the inbox, so our own visits are not counted. */
const SKIP_KEY = 'plannerpromax:skip-visits';
const IDLE_MS = 30 * 60_000;

export interface VisitDetail {
  page?: string;
  setupStep?: number;
  hasPlan?: boolean;
  faculty?: string;
}

/** The open visit's id. A new visit starts after 30 minutes without activity; tabs share one. */
export function currentVisit(now = Date.now()): string {
  const [id, at] = (localStorage.getItem(VISIT_KEY) ?? '').split('|');
  const open = Boolean(id) && now - Number(at) < IDLE_MS;
  const visit = open ? id! : newId();
  localStorage.setItem(VISIT_KEY, `${visit}|${now}`);
  return visit;
}

/** A ?from= tag on the link, or the site that linked here. */
export function visitSource(search: string, referrer: string, host: string): string {
  const tag = new URLSearchParams(search).get('from');
  if (tag) return tag;
  try {
    const from = new URL(referrer).hostname;
    return from === host ? '' : from;
  } catch {
    return '';
  }
}

// Read once, when the page loads. Later visits from the same open tab have no source.
let source = visitSource(location.search, document.referrer, location.hostname);
let lastPage: VisitDetail | null = null;
let queue: Promise<unknown> = Promise.resolve();

export function recordVisit(detail: VisitDetail, enabled = import.meta.env.PROD): void {
  if (!enabled || navigator.webdriver) return;
  if (detail.page) lastPage = detail;
  // One at a time, so the first answer's cookie is set before the next request.
  queue = queue.then(async () => {
    try {
      if (localStorage.getItem(SKIP_KEY)) return;
      const body = JSON.stringify({ visit: currentVisit(), source, ...detail });
      await fetch('/api/visit', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true });
      source = '';
    } catch {
      // offline or storage blocked: counting must never get in the way
    }
  });
}

// Coming back to a tab left open counts as a visit too.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !lastPage) return;
  const at = Number((localStorage.getItem(VISIT_KEY) ?? '').split('|')[1]);
  if (Date.now() - at >= IDLE_MS) recordVisit(lastPage);
});

export function skipOwnVisits(): void {
  try {
    localStorage.setItem(SKIP_KEY, '1');
  } catch {
    // private mode
  }
}

/** The faculty a degree belongs to. CHS degrees are also listed under Arts and Science, so those count as CHS. */
export async function facultyOf(degreeId: string | null): Promise<string> {
  const { default: catalogue } = await import('../../../../config/catalogue.json');
  const id = catalogue.faculties.find((f) => (f.degrees as { id: string }[]).some((d) => d.id === degreeId))?.id ?? 'other';
  return id === 'fass' || id === 'fos' ? 'chs' : id;
}
