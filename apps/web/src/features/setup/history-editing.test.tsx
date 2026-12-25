import { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../../../../packages/curriculum/test/load';
import { fillAssumedHistory, initialAnswers, type WizardState } from './answers';
import { StepHistory } from './steps';

const data = loadConfig();
vi.mock('@/lib/curriculum', async (original) => ({ ...(await original<typeof import('@/lib/curriculum')>()), useCurriculum: () => ({ status: 'ready', data }) }));
vi.mock('@/lib/nusmods', () => ({
  getModuleList: async () => ({ value: [{ moduleCode: 'CS2100', title: 'Computer Organisation', semesters: [1, 2] }] }),
  getDroppedModules: async () => [],
  getModule: async () => {
    throw new Error('offline');
  },
}));
afterEach(cleanup);
let latest: WizardState;
function History() {
  const [a, setA] = useState(() => {
    const a = { ...initialAnswers(), matricYear: 2025, degreeId: 'soc-cs', currentSem: 'Y2S2' };
    fillAssumedHistory(data, a);
    return a;
  });
  latest = a;
  return (
    <StepHistory
      data={data}
      a={a}
      set={(edit) =>
        setA((prev) => {
          const next = structuredClone(prev);
          edit(next);
          return next;
        })
      }
    />
  );
}
describe('explicit course history', () => {
  it('keeps the usual courses when a course is added to a semester', async () => {
    render(<History />);
    fireEvent.click(screen.getByRole('button', { name: 'Search to add a course to Y2 Sem 1' }));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Search courses' }), { target: { value: 'CS2100' } });
    fireEvent.click(await screen.findByRole('button', { name: /^CS2100 / }));
    fireEvent.click(await screen.findByRole('button', { name: 'Move to Y2 Sem 1' }));
    await waitFor(() => expect(latest.history.find((h) => h.code === 'CS2100')).toMatchObject({ sem: 'Y2S1', grade: '' }));
    const usual = latest.assumedPool.filter((h) => h.sem === 'Y2S1' && h.code !== 'CS2100').map((h) => h.code);
    expect(usual.length).toBeGreaterThan(0);
    expect(latest.history.map((h) => h.code)).toEqual(expect.arrayContaining(usual));
    expect(latest.history.every((h) => h.sem === 'Y2S1')).toBe(true);
  });
  it('imports only the courses named in a NUSMods link', async () => {
    render(<History />);
    const sem = document.getElementById('history-Y2S1')!;
    fireEvent.click(within(sem).getByRole('button', { name: 'NUSMods link' }));
    const input = within(sem).getByRole('textbox', { name: /NUSMods share link/ });
    fireEvent.change(input, { target: { value: 'https://nusmods.com/timetable/sem-1/share?CS2100=LEC:1' } });
    fireEvent.submit(input.closest('form')!);
    await waitFor(() => expect(latest.history).toHaveLength(1));
    expect(latest.history[0]).toMatchObject({ code: 'CS2100', sem: 'Y2S1' });
  });
  it('keeps the other usual courses when one is removed', () => {
    render(<History />);
    const sem = document.getElementById('history-Y2S1')!;
    fireEvent.click(within(sem).getByRole('radio', { name: 'Some are different' }));
    fireEvent.click(within(sem).getByRole('button', { name: 'Didn’t take CS2103T' }));
    expect(latest.history.length).toBeGreaterThan(0);
    expect(latest.history.map((h) => h.code)).not.toContain('CS2103T');
    expect(latest.skipped).toContain('CS2103T');
  });
});
