import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { SetupWizard } from './setup-wizard';

const next = () => fireEvent.click(screen.getByRole('button', { name: /^(Next|Continue)/ }));
afterEach(async () => {
  cleanup();
  await db.plans.clear();
  await db.meta.clear();
});

it('warns on affected selection and carries an explicit acknowledgement into the saved plan', async () => {
  render(<SetupWizard />);
  fireEvent.click(await screen.findByRole('radio', { name: 'AY2023/24' }, { timeout: 10_000 }));
  fireEvent.change(screen.getByRole('combobox', { name: 'Faculty or school' }), { target: { value: 'music' } });
  fireEvent.click(screen.getByRole('button', { name: 'Yong Siew Toh Conservatory of Music' }));
  fireEvent.change(await screen.findByRole('combobox', { name: 'Degree or major' }), { target: { value: 'audio' } });
  fireEvent.click(screen.getByRole('button', { name: 'BMus (Honours) — Audio Arts and Sciences' }));
  expect(await screen.findByRole('alert', { name: 'Curriculum credits need confirmation' })).toBeTruthy();
  expect(screen.getByText('Partly checked against NUS.')).toBeTruthy();
  next();
  // Moving to another step does not silently dismiss the warning.
  expect(screen.getByRole('alert', { name: 'Curriculum credits need confirmation' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'I understand' }));
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  next();
  fireEvent.click(screen.getByRole('radio', { name: /^Y1 Sem 1/ }));
  next();
  next();
  fireEvent.click(screen.getByRole('button', { name: /^Continue/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Create my plan' }));
  await waitFor(async () => expect(await db.plans.count()).toBe(1));
  expect((await db.plans.toArray())[0]!.acknowledgedWarnings).toEqual(['curriculum-v1:music-audio:2023']);
}, 15_000);
