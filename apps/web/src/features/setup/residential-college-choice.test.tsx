import { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { requirementProgress } from '@plannerpromax/curriculum';
import { newModule } from '@plannerpromax/domain';
import { initialAnswers, type WizardState } from './answers';
import { StepDegree } from './steps';
import { loadCurriculum } from '@/lib/curriculum';
import { db } from '@/lib/db';
import { plans } from '@/lib/plans';
import { routeTree } from '@/routeTree.gen';

afterEach(async () => {
  cleanup();
  await db.plans.clear();
  await db.snapshots.clear();
});
const radio = (group: string, name: string) => within(screen.getByRole('radiogroup', { name: group })).getByRole('radio', { name });

describe('residential programme selection', () => {
  it('setup selects all four colleges, distinguishes residence, clears NUSC and rejects earlier Acacia cohorts', async () => {
    const data = await loadCurriculum();
    function Harness() {
      const [a, set] = useState<WizardState>({ ...initialAnswers(), facultyId: 'soc', degreeId: 'soc-cs', matricYear: 2026 });
      return (
        <>
          <StepDegree
            data={data}
            a={a}
            set={(update) =>
              set((old) => {
                const next = structuredClone(old);
                update(next);
                return next;
              })
            }
          />
          <output data-testid="answer">{JSON.stringify(a.combination)}</output>
        </>
      );
    }
    render(<Harness />);
    for (const c of ['Tembusu College', 'Residential College 4', 'College of Alice & Peter Tan', 'Acacia College']) {
      fireEvent.click(radio('Residential college', c));
      expect(radio('College programme', 'Full UTCP').getAttribute('aria-checked')).toBe('true');
    }
    fireEvent.click(radio('College programme', 'Residence only / reduced programme'));
    expect(JSON.parse(screen.getByTestId('answer').textContent!).utcp).toBe(false);
    fireEvent.click(radio('College programme', 'Full UTCP'));
    fireEvent.click(radio('Acacia programming exemption (APC)', 'Approved APC exemption'));
    expect(JSON.parse(screen.getByTestId('answer').textContent!).utcpAcaciaApc).toBe(true);
    fireEvent.click(radio('Are you a NUSC student?', 'Yes'));
    expect(JSON.parse(screen.getByTestId('answer').textContent!).residentialCollege).toBeUndefined();
    fireEvent.click(radio('Residential college', 'Acacia College'));
    expect(JSON.parse(screen.getByTestId('answer').textContent!).nusCollege).toBeUndefined();
    fireEvent.click(radio('Matriculation year', 'AY2024/25'));
    expect(JSON.parse(screen.getByTestId('answer').textContent!).residentialCollege).toBeUndefined();
    expect(radio('Residential college', 'Acacia College').hasAttribute('disabled')).toBe(true);
  });
  it('Settings persists changes, re-files courses, updates requirements and supports Undo', async () => {
    const made = await plans.create({
      name: 'RC plan',
      degreeId: 'soc-cs',
      matricYear: 2026,
      currentSem: 'Y1S2',
      modules: [newModule({ id: 'junior', code: 'UTC1702B', sem: 'Y1S1', category: 'UE', grading: 'CSU', grade: 'CS', final: true, units: 4 })],
    });
    const data = await loadCurriculum();
    render(<RouterProvider router={createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ['/settings'] }) })} />);
    await screen.findByRole('radiogroup', { name: 'Residential college' });
    fireEvent.click(radio('Residential college', 'Residential College 4'));
    const saved = async () => (await db.plans.get(made.id))!;
    await waitFor(async () => expect((await saved()).combination?.residentialCollege).toBe('rc4'));
    expect((await saved()).modules[0]).toMatchObject({ category: 'UTCP-JS', grade: 'CS', sem: 'Y1S1' });
    expect(requirementProgress(data, await saved())!.degree.requiredCourses.some((g) => g.codes.includes('ES2660'))).toBe(false);
    fireEvent.click(radio('Residential college', 'No RC'));
    await waitFor(async () => expect((await saved()).combination?.residentialCollege).toBeUndefined());
    expect((await saved()).modules[0]!.category).toBe('UE');
    await plans.undo(made.id);
    expect((await saved()).combination?.residentialCollege).toBe('rc4');
    expect((await saved()).modules[0]!.category).toBe('UTCP-JS');
  });
});
