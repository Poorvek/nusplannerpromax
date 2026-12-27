import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptyPlan } from '@plannerpromax/domain';
import { FeedbackTrackingView } from './feedback-tracking-view';
import { TrackingReceipt } from './tracking-receipt';
import { sendFeedback } from './send';
import { db } from '@/lib/db';

const token = 'a'.repeat(64);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState({}, '', '/');
});
const at = (hash = token) => window.history.replaceState({}, '', `/feedback#${hash}`);
const result = (status = 'new', note = '') => Response.json({ status, submittedAt: '2026-12-25T00:00:00Z', resolutionNote: note });

describe('feedback tracking page', () => {
  it('opens without a plan, keeps the token out of request URLs, and refreshes updates', async () => {
    at();
    const fetcher = vi.fn().mockResolvedValueOnce(result()).mockResolvedValueOnce(result('done', 'Fixed in the new release.'));
    vi.stubGlobal('fetch', fetcher);
    render(<FeedbackTrackingView />);
    expect(await screen.findByRole('heading', { name: 'Received' })).toBeTruthy();
    expect(fetcher).toHaveBeenCalledWith(
      '/api/feedback-status',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ token }), cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Refresh status' }));
    expect(await screen.findByRole('heading', { name: 'Resolved' })).toBeTruthy();
    expect(screen.getByText('Fixed in the new release.')).toBeTruthy();
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow');
  });
  it('handles invalid and missing links without making a request', async () => {
    at('bad');
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    render(<FeedbackTrackingView />);
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringContaining('invalid or incomplete'));
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('shows missing-report and network failures and renders notes as plain text', async () => {
    at();
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({ error: 'Link unavailable.' }, { status: 404 }))
        .mockRejectedValueOnce(new Error('Offline'))
        .mockResolvedValueOnce(result('seen', '<script>private()</script>')),
    );
    render(<FeedbackTrackingView />);
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Link unavailable.');
    fireEvent.click(screen.getByRole('button', { name: 'Refresh status' }));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Offline');
    fireEvent.click(screen.getByRole('button', { name: 'Refresh status' }));
    expect(await screen.findByText('<script>private()</script>')).toBeTruthy();
    expect(document.querySelector('main script')).toBeNull();
  });
  it('loads a different private link when the fragment changes', async () => {
    at();
    const fetcher = vi.fn(async () => result());
    vi.stubGlobal('fetch', fetcher);
    render(<FeedbackTrackingView />);
    await screen.findByRole('heading', { name: 'Received' });
    await act(async () => {
      at('b'.repeat(64));
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    expect(fetcher.mock.calls[1]).toBeDefined();
  });
});

describe('private receipt', () => {
  it('provides a copyable link and keeps it available when clipboard access is refused', async () => {
    const writeText = vi.fn().mockRejectedValueOnce(new Error('denied')).mockResolvedValueOnce(undefined);
    vi.stubGlobal('navigator', { onLine: true, clipboard: { writeText } });
    const url = `${window.location.origin}/feedback#${token}`;
    render(<TrackingReceipt url={url} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy private link' }));
    expect(await screen.findByRole('status')).toHaveProperty('textContent', expect.stringContaining('Copy the link from the box'));
    expect(screen.getByRole('textbox', { name: 'Private feedback tracking link' })).toHaveProperty('value', url);
    fireEvent.click(screen.getByRole('button', { name: 'Copy private link' }));
    await screen.findByText('Private link copied.');
    expect(writeText).toHaveBeenLastCalledWith(url);
    expect(screen.getByRole('link', { name: 'View status' }).getAttribute('href')).toBe(url);
  });
  it('returns the anonymous receipt even if saving local metadata fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ ok: true, trackingToken: token }, { status: 201 })),
    );
    vi.spyOn(db.meta, 'put').mockRejectedValueOnce(new Error('storage blocked'));
    const plan = emptyPlan({ id: 'p', name: 'P', matricYear: 2026 });
    expect(await sendFeedback(plan, '/plan', { type: 'bug', message: 'Broken', email: '', attachPlan: false, screenshot: null })).toEqual({
      ok: true,
      trackingUrl: `${window.location.origin}/feedback#${token}`,
    });
  });
});
