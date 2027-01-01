import { additionalParts, emptyCombination } from '@plannerpromax/curriculum';
import { newModule } from '@plannerpromax/domain';
import { expect, it, vi } from 'vitest';
import { loadConfig } from '../../../../packages/curriculum/test/load';
import { plans } from './plans';

const data = loadConfig();
vi.mock('./curriculum', () => ({ loadedCurriculum: () => data }));

it('saves a space for the basket still short once a change fills its own', async () => {
  const combination = { ...emptyCombination(), minors: ['minor-entrepreneurship'] };
  const [foundation, advanced] = additionalParts(data, combination, 2025)[0]!.baskets;
  const course = (code: string) => newModule({ id: code, code, sem: 'Y2S1', units: 4, category: 'UE' });
  const space = {
    id: 'f',
    sem: 'Y4S2',
    units: 4,
    category: 'UE',
    label: `Entrepreneurship: ${foundation!.name}`,
    detail: foundation!.detail!,
    programme: 'Minor: Entrepreneurship',
    codes: foundation!.codes!,
    kind: 'basket' as const,
  };
  const made = await plans.create({ name: 'P', matricYear: 2025, currentSem: 'Y2S2', degreeId: 'soc-bais', combination, modules: [course('MNO1706X')], slots: [space] });
  const next = await plans.update(made.id, 'Added', (d) => void d.modules.push(course('MKT1705X')));
  expect(next.slots).toEqual([{ ...space, label: `Entrepreneurship: ${advanced!.name}`, detail: advanced!.detail, codes: advanced!.codes }]);
  await plans.undo(made.id);
});
