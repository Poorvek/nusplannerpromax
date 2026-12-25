import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResolutionEditor } from './resolution-editor';
import type { Report } from './inbox';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const report = { id: 'report', context: {}, status: 'seen', has_tracking: true } as Report;
const revision = '11111111-2222-4333-8444-555555555555';
describe('resolution editor', () => {
  it('saves a note independently of status and sends the revision on later edits', async () => {
    const fetcher = vi.fn(async () => Response.json({ note: 'Fixed', revision }));
    vi.stubGlobal('fetch', fetcher);
    const saved = vi.fn();
    render(<ResolutionEditor report={report} onSaved={saved} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Resolution note' }), { target: { value: 'Fixed' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save resolution note' }));
    await waitFor(() => expect(saved).toHaveBeenCalledWith('Fixed', revision));
    expect(JSON.parse(String((fetcher.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({ action: 'resolution', id: 'report', note: 'Fixed', revision: null });
    fireEvent.change(screen.getByRole('textbox', { name: 'Resolution note' }), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save resolution note' }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    expect(JSON.parse(String((fetcher.mock.calls[1] as unknown as [string, RequestInit])[1].body))).toMatchObject({ note: '', revision });
  });
  it('retains the draft when a conflicting save is rejected', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ error: 'The note changed. Refresh the inbox before saving again.' }, { status: 409 })),
    );
    render(<ResolutionEditor report={report} onSaved={vi.fn()} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Resolution note' }), { target: { value: 'My draft' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save resolution note' }));
    await screen.findByText('The note changed. Refresh the inbox before saving again.');
    expect(screen.getByRole('textbox', { name: 'Resolution note' })).toHaveProperty('value', 'My draft');
  });
});
