import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChipGroup, SearchPicker } from './pickers';

afterEach(cleanup);

const degrees = [
  { value: 'bza', label: 'Business Analytics' },
  { value: 'bais', label: 'Business Administration' },
  { value: 'cs', label: 'Computer Science' },
];

describe('keyboard in pickers', () => {
  it('picks a degree from the search list with arrows and Enter', () => {
    const onChange = vi.fn();
    render(<SearchPicker label="Degree or major" placeholder="Search degrees" options={degrees} value="" onChange={onChange} />);
    const box = screen.getByRole('combobox', { name: 'Degree or major' });
    fireEvent.change(box, { target: { value: 'business' } });
    expect(screen.getAllByRole('option')).toHaveLength(2);
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    expect(box.getAttribute('aria-activedescendant')).toBe(screen.getAllByRole('option')[1]!.id);
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('bais');
  });

  it('leaves Enter alone while no option is highlighted', () => {
    const onChange = vi.fn();
    render(<SearchPicker label="Degree or major" placeholder="Search degrees" options={degrees} value="" onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('moves a chip selection with the arrow keys, wrapping at the ends', () => {
    function Harness() {
      const [v, setV] = useState<number | null>(2024);
      return <ChipGroup label="Matriculation year" value={v} onChange={setV} options={[2023, 2024, 2025].map((y) => ({ value: y, label: `AY${y}` }))} />;
    }
    render(<Harness />);
    const radio = (n: string) => screen.getByRole('radio', { name: n });
    expect(radio('AY2024').tabIndex).toBe(0);
    expect(radio('AY2023').tabIndex).toBe(-1);
    fireEvent.keyDown(radio('AY2024'), { key: 'ArrowRight' });
    expect(radio('AY2025').getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(radio('AY2025'));
    fireEvent.keyDown(radio('AY2025'), { key: 'ArrowRight' });
    expect(radio('AY2023').getAttribute('aria-checked')).toBe('true');
    fireEvent.keyDown(radio('AY2023'), { key: 'ArrowUp' });
    expect(radio('AY2025').getAttribute('aria-checked')).toBe('true');
  });
});
