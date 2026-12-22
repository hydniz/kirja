import { useEffect } from 'react';

let count = 0;

/** Counts sheets and viewers in the native apps, where no page can be asked for its dialogs. */
export function useOpenDialog(open: boolean) {
  useEffect(() => {
    if (!open) return;
    count += 1;
    return () => {
      count -= 1;
    };
  }, [open]);
}

export const isDialogOpen = () => count > 0;
