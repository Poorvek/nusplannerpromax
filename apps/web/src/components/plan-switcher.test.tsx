import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { plans } from '@/lib/plans';
import { routeTree } from '@/routeTree.gen';

afterEach(async () => { cleanup(); await db.plans.clear(); });

it('opens the themed menu, supports keyboard navigation and switches plans', async () => {
  const base = { matricYear: 2025, currentSem: 'Y2S2' };
  await plans.create({ ...base, name: 'Original' });
  await plans.create({ ...base, name: 'Alternative' });
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ['/plan'] }) });
  render(<RouterProvider router={router} />);
  const trigger = (await screen.findAllByRole('button', { name: 'Active plan: Alternative' }))[0]!;
  fireEvent.click(trigger);
  const dialog = await screen.findByRole('dialog', { name: 'Switch plan' });
  const menu = within(dialog);
  expect(menu.getByRole('button', { name: 'Alternative', pressed: true })).toBeTruthy();
  expect(menu.getByRole('button', { name: 'New plan' })).toBeTruthy();
  expect(menu.getByRole('button', { name: 'Compare plans' })).toBeTruthy();
  fireEvent.keyDown(dialog, { key: 'End' });
  expect(document.activeElement).toBe(menu.getByRole('button', { name: 'Copy read-only link' }));
  fireEvent.click(menu.getByRole('button', { name: 'Original' }));
  await waitFor(() => expect(screen.getAllByRole('button', { name: 'Active plan: Original' }).length).toBeGreaterThan(0));
  expect(screen.queryByRole('dialog', { name: 'Switch plan' })).toBeNull();
});
