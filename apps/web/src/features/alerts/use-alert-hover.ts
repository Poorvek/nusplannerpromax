import { useEffect, useRef, type PointerEvent } from 'react';
import { isHover } from '@/lib/hover';

export function useAlertHover(open: boolean, change: (open: boolean) => void, closeOnLeave = true) {
  const timer = useRef<number | undefined>(undefined);
  const cancel = () => window.clearTimeout(timer.current);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') cancel(); };
    window.addEventListener('keydown', escape);
    window.addEventListener('blur', cancel);
    return () => {
      cancel();
      window.removeEventListener('keydown', escape);
      window.removeEventListener('blur', cancel);
    };
  }, [open]);

  return {
    onPointerEnter(event: PointerEvent) {
      if (!isHover(event) || event.buttons) return;
      cancel();
      // Keep a fresh alert open while it is being read.
      if (open) change(true);
      else timer.current = window.setTimeout(() => change(true), 200);
    },
    onPointerLeave(event: PointerEvent) {
      cancel();
      if (open && closeOnLeave && isHover(event)) change(false);
    },
    onPointerCancel: cancel,
    onClickCapture: cancel,
  };
}
