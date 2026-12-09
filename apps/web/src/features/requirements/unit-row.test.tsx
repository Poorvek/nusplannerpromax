import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { UnitRow } from './requirements-view';

const row = (done: number, planned: number, toPick: number) => {
  render(<UnitRow u={{ id: 'ue', name: 'Unrestricted electives', target: 40, done, planned, toPick, issues: [] }} onFind={() => {}} />);
};

afterEach(cleanup);

describe('UnitRow', () => {
  it('does not call empty Pick spaces planned', () => {
    row(0, 0, 40);
    expect(screen.getByText('40u to pick')).toBeTruthy();
    expect(screen.getByText('0/40u')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Unrestricted electives: 40u to pick/ })).toBeTruthy();
  });
  it('says planned once real courses cover the target', () => {
    row(8, 32, 0);
    expect(screen.getByText('Planned')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('reports a shortfall before spaces to pick', () => {
    row(0, 20, 12);
    expect(screen.getByText('8u short')).toBeTruthy();
  });
});
