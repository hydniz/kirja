const WRITING = 'input, textarea, select, [contenteditable]';
const PRESSED_BY_SPACE = 'button, a, summary, [role]:not([role=main], [role=heading], [role=none])';

/** Calls back for single keys. The listener says whether it used the key. */
export function listenToKeys(listener: (key: string) => boolean): () => void {
  const onKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target as HTMLElement;
    if (target.closest(WRITING)) return;
    if (event.key === ' ' && target.closest(PRESSED_BY_SPACE)) return;
    if (document.querySelector('[role=dialog]')) return;
    if (listener(event.key)) event.preventDefault();
  };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}
