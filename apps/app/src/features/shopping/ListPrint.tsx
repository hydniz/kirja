import type { ListToSend } from './send-list';

export interface ListPrintProps {
  list: ListToSend;
  /** The page is back to normal. */
  onDone: () => void;
}

/** Only browsers print. */
export function ListPrint(_: ListPrintProps) {
  return null;
}
