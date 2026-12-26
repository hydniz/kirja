import { useEffect, useRef, useState } from 'react';
import type { Rect } from '@/ui';

const DURATION = 240;

/** Moves the light from one part to the next, so that the eye can follow. */
export function useGlide(target: Rect | null, still: boolean): Rect | null {
  const [shown, setShown] = useState<Rect | null>(null);
  const last = useRef<Rect | null>(null);
  useEffect(() => {
    const from = last.current;
    const begin = Date.now();
    const show = () => {
      const passed = still || !from ? 1 : Math.min(1, (Date.now() - begin) / DURATION);
      const eased = 1 - (1 - passed) ** 3;
      const mix = (key: keyof Rect) =>
        from && target ? from[key] + (target[key] - from[key]) * eased : target![key];
      last.current = target && {
        x: mix('x'),
        y: mix('y'),
        width: mix('width'),
        height: mix('height'),
      };
      setShown(last.current);
      if (target && passed < 1) frame = requestAnimationFrame(show);
    };
    let frame = requestAnimationFrame(show);
    return () => cancelAnimationFrame(frame);
  }, [target, still]);
  return shown;
}
