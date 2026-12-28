import { newModule } from '@plannerpromax/domain';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { PlacementNote } from './placement-note';

afterEach(cleanup);

const show = (placementNote: string, extra = {}) =>
  render(<PlacementNote m={{ ...newModule({ id: 'a', code: 'XX1000', sem: 'Y3S2' }), placementNote, ...extra }} semLabel="Y3 Sem 2" />);
const tags = () => screen.getAllByRole('listitem').map((x) => x.textContent!.trim());

it('shows why a course was placed as tags', () => {
  show('Moved from Y2 Sem 2 to come after its prerequisites. Placed after MA1521, ST2334. Only offered in Sem 2.', { placementSource: 'https://example.com' });
  expect(tags()).toEqual(['Moved Y2 Sem 2Y3 Sem 2', 'Needs MA1521 and ST2334 first', 'Sem 2 only', 'Source']);
  expect(screen.queryByText(/Moved from/)).toBeNull();
});

it('gives the other reasons for a move', () => {
  show('Moved from Y1 Sem 1 (a later course needs it sooner). Only offered in special term.');
  expect(tags()).toEqual(['Moved Y1 Sem 1Y3 Sem 2', 'Another course needs it earlier', 'Special term only']);
});

it('keeps a reason it does not know as written, and says nothing the badge already says', () => {
  show('Could not be placed automatically: No free semester left.');
  expect(screen.getByText('Could not be placed automatically: No free semester left.')).toBeTruthy();
  cleanup();
  expect(show('Placed by you.').container.textContent).toBe('');
});
