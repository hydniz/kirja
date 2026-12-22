import { useState } from 'react';
import { useGlobalShortcut } from '@/lib/use-shortcut';
import { ManualTimer } from './ManualTimer';

/** The key for a new timer, on every screen. */
export function TimerShortcut() {
  const [open, setOpen] = useState(false);
  useGlobalShortcut('t', () => setOpen(true));
  return <ManualTimer open={open} onClose={() => setOpen(false)} />;
}
