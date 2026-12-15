import { emptyPlan } from '@plannerpromax/domain';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/lib/db';
import { blurGrades } from './capture';
import { loadDraft, saveDraft } from './feedback-store';
import { feedbackPromptDue } from './prompt-rules';
import { feedbackContext, sendFeedback } from './send';

const DAY = 86_400_000;
const now = Date.parse('2026-12-15T10:00:00Z');
const ago = (days: number) => new Date(now - days * DAY).toISOString();

describe('feedbackPromptDue', () => {
  it('waits three days after the first plan', () => {
    expect(feedbackPromptDue({ firstUsedAt: ago(2) }, now)).toBe(false);
    expect(feedbackPromptDue({ firstUsedAt: ago(3) }, now)).toBe(true);
  });

  it('asks at most once a week', () => {
    expect(feedbackPromptDue({ firstUsedAt: ago(30), dismissedAt: ago(6) }, now)).toBe(false);
    expect(feedbackPromptDue({ firstUsedAt: ago(30), dismissedAt: ago(7) }, now)).toBe(true);
  });

  it('never asks again once feedback was sent', () => {
    expect(feedbackPromptDue({ firstUsedAt: ago(90), sentAt: ago(60), dismissedAt: ago(60) }, now)).toBe(false);
  });

  it('does not ask before there is a plan', () => {
    expect(feedbackPromptDue({}, now)).toBe(false);
  });
});

describe('blurGrades', () => {
  it('blurs grades and GPA figures, and leaves other text alone', () => {
    const root = document.createElement('div');
    root.innerHTML = '<span>A-</span><span>A target</span><b>4.53</b><span>IS4233</span><span>Major core</span><span>4u</span>';
    blurGrades(root);
    const blurred = [...root.children].map((el) => (el as HTMLElement).style.filter === 'blur(5px)');
    expect(blurred).toEqual([true, true, true, false, false, false]);
  });
});

describe('draft', () => {
  it('keeps an unsent message and clears it once sent', () => {
    saveDraft({ type: 'idea', message: 'Dark timetable', email: '' });
    expect(loadDraft()).toEqual({ type: 'idea', message: 'Dark timetable', email: '' });
    saveDraft(null);
    expect(loadDraft().message).toBe('');
  });
});

describe('sendFeedback', () => {
  afterEach(async () => {
    vi.unstubAllGlobals();
    await db.meta.delete('feedbackSentAt');
  });

  const plan = emptyPlan({ id: 'p', name: 'Mine', matricYear: 2024, durationYears: 4, degreeId: 'soc-bais' });

  it('sends the message and context, and remembers it was sent', async () => {
    const fetchMock = vi.fn(async () => new Response('{"ok":true}', { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    const r = await sendFeedback(plan, '/plan', { type: 'bug', message: 'Broken', email: '', screenshot: null, attachPlan: false });
    expect(r).toEqual({ ok: true });
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body).toMatchObject({ type: 'bug', message: 'Broken', plan: null, screenshot: null, context: { page: '/plan', degree: 'soc-bais', intake: 'AY2024/25' } });
    expect(await db.meta.get('feedbackSentAt')).toBeTruthy();
  });

  it('attaches the plan as a share code, which leaves out grades', async () => {
    const fetchMock = vi.fn(async () => new Response('{"ok":true}', { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    await sendFeedback(plan, '/', { type: 'data', message: 'Wrong', email: '', screenshot: null, attachPlan: true });
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.plan).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("shows the server's reason and does not mark it sent", async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"error":"Too many messages. Try again later."}', { status: 429 })),
    );
    const r = await sendFeedback(plan, '/', { type: 'bug', message: 'x', email: '', screenshot: null, attachPlan: false });
    expect(r).toEqual({ ok: false, error: 'Too many messages. Try again later.' });
    expect(await db.meta.get('feedbackSentAt')).toBeUndefined();
  });

  it('describes the device in a few words', () => {
    expect(feedbackContext(plan, '/').screen).toMatch(/^\d+×\d+$/);
  });
});
