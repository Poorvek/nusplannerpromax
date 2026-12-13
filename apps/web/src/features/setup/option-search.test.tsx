import type { AdditionalProgramme } from '@plannerpromax/curriculum';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProgrammeSearch } from './option-search';

const options: AdditionalProgramme[] = [
  { id: 'minor-japanese-studies', name: 'Japanese Studies', faculty: 'Faculty of Arts and Social Sciences', minimumUnits: 20 },
  { id: 'minor-language-studies', name: 'Language Studies', faculty: 'Faculty of Arts and Social Sciences', minimumUnits: 20 },
  { id: 'minor-language-studies-japanese', name: 'Language Studies: Japanese', parentId: 'minor-language-studies', track: 'Japanese', minimumUnits: 20 },
  { id: 'minor-language-studies-korean', name: 'Language Studies: Korean', parentId: 'minor-language-studies', track: 'Korean', minimumUnits: 20 },
];

afterEach(cleanup);

describe('programme search with tracks', () => {
  it('opens Language Studies at the language you search for', () => {
    const onToggle = vi.fn();
    render(<ProgrammeSearch label="Minors" options={options} selected={[]} onToggle={onToggle} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Search minors' }), { target: { value: 'japanese' } });
    const list = within(screen.getByRole('list', { name: 'Minors results' }));
    expect(list.getByRole('button', { name: /Language Studies/, expanded: true })).toBeTruthy();
    expect(list.queryByRole('button', { name: /Korean track/ })).toBeNull();
    fireEvent.click(list.getByRole('button', { name: /Japanese track/ }));
    expect(onToggle).toHaveBeenCalledWith('minor-language-studies-japanese');
  });

  it('lists the umbrella once when browsing, and opens it to every language', () => {
    render(<ProgrammeSearch label="Minors" options={options} selected={[]} onToggle={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Browse all 2' }));
    const list = within(screen.getByRole('list', { name: 'Minors results' }));
    const umbrella = list.getByRole('button', { name: /Language Studies/, expanded: false });
    fireEvent.click(umbrella);
    expect(list.getByRole('button', { name: /Japanese track/ })).toBeTruthy();
    expect(list.getByRole('button', { name: /Korean track/ })).toBeTruthy();
  });
});
