import { emptyPlan } from '@plannerpromax/domain';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { hideSecrets } from '@/features/feedback/capture';
import { db } from '@/lib/db';
import { EnterCode } from './enter-code';
import { frameAround } from './scanner';
import { findCode, join, turnOff, turnOn } from './sync';
import { SyncCard } from './sync-card';

const CODE = 'K7QM2XPD9RTAW4HN';
const plan = emptyPlan({ id: 'p', name: 'My plan', matricYear: 2025, currentSem: 'Y2S1' });
vi.mock('./sync', () => ({
  useSyncStatus: () => ({ kind: 'ok' }),
  findCode: vi.fn(),
  join: vi.fn(),
  turnOn: vi.fn(),
  turnOff: vi.fn(),
  changeCode: vi.fn(),
  deleteSynced: vi.fn(),
}));

afterEach(async () => {
  cleanup();
  vi.clearAllMocks();
  await db.meta.clear();
});

it('takes a pasted code, shows what it holds, and only then joins', async () => {
  const found = { code: CODE, revision: 1, doc: { v: 2 as const, plan, settings: {} } };
  vi.mocked(findCode).mockRejectedValueOnce(new Error('No plan found for this code. Check each character.')).mockResolvedValue(found);
  const onDone = vi.fn();
  render(<EnterCode setup onBack={() => undefined} onDone={onDone} />);
  const get = screen.getByRole<HTMLButtonElement>('button', { name: 'Get my plan' });
  const field = screen.getByLabelText<HTMLInputElement>(/^Sync code/);
  fireEvent.change(field, { target: { value: 'k7qm-2x' } });
  expect(get.disabled).toBe(true);
  fireEvent.change(field, { target: { value: 'k7qm-2xpd-9rta-w4hn' } });
  expect(field.value).toBe('K7QM-2XPD-9RTA-W4HN');
  fireEvent.click(get);
  expect((await screen.findByRole('alert')).textContent).toMatch(/No plan found/);
  fireEvent.click(get);
  await screen.findByText('My plan');
  expect(join).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Open my plan' }));
  await waitFor(() => expect(onDone).toHaveBeenCalled());
  expect(join).toHaveBeenCalledWith(found);
});

it('keeps the code out of the page until asked, and out of feedback pictures always', async () => {
  await db.meta.put({ key: 'sync', value: JSON.stringify({ p: { code: CODE, on: true, revision: 1, settings: {}, at: new Date().toISOString() } }) });
  const { container } = render(<SyncCard plan={plan} onJoined={() => undefined} />);
  const toggle = await screen.findByRole('switch', { name: 'Sync this plan' });
  expect(toggle.textContent).toBe('ON');
  expect(container.innerHTML).not.toContain('K7QM');
  fireEvent.click(screen.getByRole('button', { name: 'Show code' }));
  const code = screen.getByText('K7QM-2XPD-9RTA-W4HN');
  const copy = container.cloneNode(true) as HTMLElement;
  hideSecrets(copy);
  expect([...copy.querySelectorAll<HTMLElement>('[data-secret]')].map((e) => e.style.opacity)).toEqual(['0', '0']);
  expect(code.style.opacity).toBe('');
  fireEvent.click(toggle);
  await waitFor(() => expect(turnOff).toHaveBeenCalledWith('p'));
});

it('starts off, with a way to enter a code', async () => {
  render(<SyncCard plan={plan} onJoined={() => undefined} />);
  const toggle = await screen.findByRole('switch', { name: 'Sync this plan' });
  expect(toggle.textContent).toBe('OFF');
  fireEvent.click(toggle);
  await waitFor(() => expect(turnOn).toHaveBeenCalledWith('p'));
  await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: 'I have a code' })).toBeTruthy());
  fireEvent.click(screen.getByRole('button', { name: 'I have a code' }));
  expect(screen.getByText('Enter your code')).toBeTruthy();
});

it('is on only for the plan it was turned on for', async () => {
  await db.meta.put({ key: 'sync', value: JSON.stringify({ p: { code: CODE, on: true, revision: 1, settings: {} } }) });
  render(<SyncCard plan={{ ...plan, id: 'other', name: 'Other plan' }} onJoined={() => undefined} />);
  expect((await screen.findByRole('switch', { name: 'Sync this plan' })).textContent).toBe('OFF');
  expect(screen.getByText('“Other plan”')).toBeTruthy();
});

it('offers a fresh start when the code no longer works', async () => {
  await db.meta.put({ key: 'sync', value: JSON.stringify({ p: { code: CODE, on: true, revision: 1, settings: {}, at: null, gone: true } }) });
  render(<SyncCard plan={plan} onJoined={() => undefined} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Start a new code' }));
  await waitFor(() => expect(turnOn).toHaveBeenCalledWith('p'));
});

it('frames a tilted code', () => {
  const f = frameAround([
    { x: 0, y: 0 },
    { x: 100, y: 100 },
    { x: 0, y: 200 },
    { x: -100, y: 100 },
  ]);
  expect(f).toMatchObject({ x: 0, y: 100, tilt: 45 });
  expect(f.size).toBeCloseTo(141.4 * 1.22, 0);
});
