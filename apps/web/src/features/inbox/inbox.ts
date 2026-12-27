import { destinations } from '@/components/navigation';
import type { FeedbackKind } from '@/features/feedback/feedback-store';
import type { Stats } from './analytics';

export type Status = 'new' | 'seen' | 'done';

export interface Report {
  id: string;
  created_at: string;
  type: FeedbackKind;
  message: string;
  email: string | null;
  context: Partial<Record<'version' | 'page' | 'browser' | 'screen' | 'degree' | 'intake' | 'resolution_note' | 'resolution_revision', string>>;
  screenshot_path: string | null;
  status: Status;
  has_plan: boolean;
  has_tracking?: boolean;
}

export const STATUS_LABEL: Record<Status, string> = { new: 'New', seen: 'Seen', done: 'Done' };
export const TYPE_LABEL: Record<FeedbackKind, string> = { bug: 'Bug', idea: 'Idea', data: 'Data is wrong', other: 'Other' };

export class InboxError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function call<T>(query: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/inbox${query}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined).catch(() => {
    throw new InboxError('Could not connect. Check your connection.', 0);
  });
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !data) throw new InboxError(data?.error ?? 'Something went wrong. Try again later.', res.status);
  return data;
}

export const loadReports = () => call<{ reports: Report[]; limit: number }>('');
export const loadPlanCode = (id: string) => call<{ plan: string }>(`?plan=${id}`).then((r) => r.plan);
export const loadStats = (days: number) => call<Stats>(`?stats=${days}`);
export const signIn = (password: string) => call('', { action: 'sign-in', password });
export const signOut = () => call('', { action: 'sign-out' });
export const saveStatus = (id: string, status: Status) => call('', { action: 'status', id, status });
export const saveResolution = (id: string, note: string, revision: string | null) => call<{ note: string; revision: string }>('', { action: 'resolution', id, note, revision });
export const screenshotUrl = (path: string) => `/api/inbox?shot=${path}`;

/** Reports for the chosen chips. The open one stays in view when its status changes, until you open another. */
export function visibleReports(reports: Report[], status: Status, type: FeedbackKind | 'all', openId?: string): Report[] {
  return reports.filter((r) => r.id === openId || (r.status === status && (type === 'all' || r.type === type)));
}

export function pageName(path: string | undefined): string {
  if (!path) return 'Unknown';
  const known = destinations.find((d) => d.to === path);
  if (known) return known.short;
  const name = path.split('/')[1] ?? '';
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** "5m ago", "2h ago", then the date. */
export function when(iso: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export const fullTime = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
