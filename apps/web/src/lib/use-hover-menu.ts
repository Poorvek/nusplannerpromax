import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { isHover } from './hover';

/** Short enough to feel instant, long enough that passing over a list opens nothing. */
const OPEN_MS = 110;
/** Time to move from the trigger to the buttons. */
const CLOSE_MS = 160;

/** Props that make a Radix popover open on hover as well as tap, click or Enter. Spread them on its trigger and content. */
export function useHoverMenu(onOpenChange?: (open: boolean) => void) {
  const [open, setOpenState] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const byKeyboard = useRef(false);
  const pressedWith = useRef('');
  useEffect(() => () => clearTimeout(timer.current), []);

  const setOpen = (o: boolean) => {
    clearTimeout(timer.current);
    if (o === open) return;
    setOpenState(o);
    onOpenChange?.(o);
  };
  const later = (o: boolean, ms: number) => (e: PointerEvent) => {
    if (!isHover(e)) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(o), ms);
  };

  return {
    open,
    setOpen,
    trigger: {
      onPointerEnter: (e: PointerEvent) => {
        byKeyboard.current = false;
        later(true, OPEN_MS)(e);
      },
      onPointerLeave: later(false, CLOSE_MS),
      onPointerDown: (e: PointerEvent) => {
        // Hovering already opened it, so a mouse click must not close it again.
        pressedWith.current = e.pointerType;
        clearTimeout(timer.current);
      },
      onClick: (e: MouseEvent) => {
        byKeyboard.current = pressedWith.current === '';
        if (pressedWith.current === 'mouse') {
          e.preventDefault();
          setOpen(true);
        }
        pressedWith.current = '';
      },
    },
    content: {
      // Not a dialog: prompts that wait for dialogs to close should stay put.
      role: 'group',
      // Only the keyboard moves focus; hovering must not take it from a field.
      onOpenAutoFocus: (e: Event) => {
        e.preventDefault();
        if (byKeyboard.current) (e.currentTarget as HTMLElement).querySelector<HTMLElement>('a, button')?.focus();
      },
      onCloseAutoFocus: (e: Event) => {
        if (!byKeyboard.current) e.preventDefault();
      },
      onPointerEnter: () => clearTimeout(timer.current),
      onPointerLeave: later(false, CLOSE_MS),
      // The page around the trigger may react to clicks too.
      onClick: (e: MouseEvent) => e.stopPropagation(),
    },
  };
}
