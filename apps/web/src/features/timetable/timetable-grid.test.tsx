import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HorizontalGrid, VerticalGrid, type GridLesson } from './timetable-grid';

afterEach(cleanup);

// A class can keep its time but change rooms after the first teaching week.
const weeks = Array.from({ length: 10 }, (_, i) => i + 4);
function lessons(type: string, split: string): GridLesson[] {
  return ['30', '31', '32'].flatMap((classNo, i) =>
    [
      { venue: 'S16-0522', weeks: [3] },
      { venue: split === 'weeks only' ? 'S16-0522' : 'S16-06118', weeks: split === 'room only' ? [3] : weeks },
    ].map((meeting) => ({
      code: 'ST2334',
      lessonType: type,
      classNo,
      day: 'Friday',
      startTime: `${13 + i}00`,
      endTime: `${14 + i}00`,
      colour: '#0e7490',
      selected: false,
      options: 3,
      ...meeting,
    })),
  );
}

describe.each([
  ['horizontal', HorizontalGrid],
  ['vertical', VerticalGrid],
] as const)('%s class switching', (_layout, Grid) => {
  it.each(['Tutorial', 'Lecture', 'Laboratory'].flatMap((type) => ['weeks and room', 'weeks only', 'room only'].map((split) => [type, split])))(
    'removes the previous %s group after repeated swaps (%s)',
    (type, split) => {
      const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        function Timetable() {
          const [selected, select] = useState('30');
          const [picking, pick] = useState(false);
          return (
            <Grid
              days={['Friday']}
              firstHour={8}
              hours={[8, 9, 10, 11, 12, 13, 14, 15, 16]}
              lessons={lessons(type, split)
                .filter((p) => picking || p.classNo === selected)
                .map((p) => ({ ...p, selected: p.classNo === selected }))}
              picking={picking ? { code: 'ST2334', type } : null}
              settled={null}
              clashing={new Set()}
              ghostClash={new Set()}
              onDirections={() => {}}
              onLesson={(p) => {
                if (p.selected) pick(!picking);
                else {
                  select(p.classNo);
                  pick(false);
                }
              }}
            />
          );
        }
        const { container } = render(<Timetable />);
        for (const classNo of ['31', '32', '30', '32', '31']) {
          fireEvent.click(screen.getAllByRole('button')[0]!);
          expect(screen.getAllByRole('button')).toHaveLength(6);
          fireEvent.click(screen.getAllByRole('button', { name: new RegExp(`ST2334 ${type} ${classNo},.*swap to this class`) })[0]!);
          const blocks = screen.getAllByRole('button');
          expect(blocks).toHaveLength(2);
          for (const block of blocks) expect(block.getAttribute('aria-label')).toContain(`${type} ${classNo},`);
          expect(container.textContent).toContain('Week 3');
          if (split !== 'room only') expect(container.textContent).toContain('Weeks 4–13');
        }
        expect(errors).not.toHaveBeenCalled();
      } finally {
        errors.mockRestore();
      }
    },
  );

  it('switches on a click, and offers directions on hover without switching', async () => {
    const onLesson = vi.fn();
    const onDirections = vi.fn();
    const [lesson] = lessons('Tutorial', 'weeks and room');
    render(
      <Grid
        days={['Friday']}
        firstHour={8}
        hours={[8, 9, 10, 11, 12, 13, 14, 15, 16]}
        lessons={[{ ...lesson!, selected: true }]}
        picking={null}
        settled={null}
        clashing={new Set()}
        ghostClash={new Set()}
        onLesson={onLesson}
        onDirections={onDirections}
      />,
    );
    const block = screen.getByRole('button', { name: /^ST2334/ });
    fireEvent.pointerEnter(block, { pointerType: 'mouse' });
    fireEvent.click(await screen.findByRole('button', { name: 'Directions' }));
    expect(onDirections).toHaveBeenCalledOnce();
    expect(onLesson).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Directions' })).toBeNull();

    fireEvent.click(block);
    expect(onLesson).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Directions' })).toBeNull();
  });
});
