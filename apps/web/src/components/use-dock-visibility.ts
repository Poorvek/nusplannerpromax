import { useCallback, useEffect, useRef, useState } from 'react';
import type { Edge } from '@/lib/appearance';
import { isHover } from '@/lib/hover';

export function useDockVisibility(edge: Edge, auto: boolean) {
  const [asleep, setAsleep] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const hover = useRef(false);
  const keyboard = useRef(false);
  const pressing = useRef(false);

  const wake = useCallback(() => {
    window.clearTimeout(timer.current);
    setAsleep(false);
    if (auto) timer.current = window.setTimeout(() => {
      // A stationary pointer must still be able to read a three-second preview.
      if (!hover.current && !keyboard.current && !pressing.current) setAsleep(true);
    }, 3000);
  }, [auto]);

  useEffect(() => {
    wake();
    function edgeMove(event: PointerEvent) {
      if (!isHover(event) || event.buttons) return;
      const distance = edge === 'top' ? event.clientY : edge === 'left' ? event.clientX : edge === 'right' ? innerWidth - event.clientX : innerHeight - event.clientY;
      if (distance <= 10) wake();
    }
    function release() {
      if (!pressing.current) return;
      pressing.current = false;
      wake();
    }
    function reset() {
      hover.current = keyboard.current = pressing.current = false;
      wake();
    }
    if (auto) window.addEventListener('pointermove', edgeMove, { passive: true });
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', reset);
    return () => {
      window.clearTimeout(timer.current);
      window.removeEventListener('pointermove', edgeMove);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('blur', reset);
    };
  }, [edge, auto, wake]);

  return {
    asleep: auto && asleep, wake,
    over(value: boolean) { hover.current = value; wake(); },
    focus(value: boolean) { keyboard.current = value; wake(); },
    press() { pressing.current = true; keyboard.current = false; wake(); },
  };
}
