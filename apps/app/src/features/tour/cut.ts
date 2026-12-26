/** The part of an element this needs, the same in browsers and in native apps. */
export interface Box {
  readonly children?: ArrayLike<Box>;
  getBoundingClientRect?: () => { top: number; bottom: number; height: number };
}

/** A cut this far down shows enough, there is no need to look inside the next block. */
const ENOUGH = 0.4;

interface Span {
  box: Box;
  top: number;
  bottom: number;
}

/**
 * How much of a high part can be framed without a line through its content: up to the end of the
 * last block that fits. Null when there is no such place.
 */
export function cleanHeight(part: Box, most: number): number | null {
  const top = part.getBoundingClientRect?.().top;
  if (top === undefined) return null;
  const cut = lastEnd(part, top, top + most);
  return cut === null || cut <= top ? null : cut - top;
}

function lastEnd(box: Box, top: number, limit: number): number | null {
  const spans = Array.from(box.children ?? []).flatMap((child): Span[] => {
    const rect = child.getBoundingClientRect?.();
    return rect && rect.height > 0 ? [{ box: child, top: rect.top, bottom: rect.bottom }] : [];
  });
  const over = spans.filter((span) => span.bottom > limit && span.top < limit);
  const free = Math.min(limit, ...over.map((span) => span.top));
  const ends = spans.map((span) => span.bottom).filter((bottom) => bottom <= free);
  const end = ends.length > 0 ? Math.max(...ends) : null;
  if (end !== null && end - top >= (limit - top) * ENOUGH) return end;
  // Things side by side, such as a photo and a text, have no common end to look for.
  const inside = over.length === 1 ? lastEnd(over[0]!.box, top, limit) : null;
  return inside ?? end;
}
