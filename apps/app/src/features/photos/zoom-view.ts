/** How a photo is enlarged. Moved in pixels from the middle of the view. */
export interface ZoomView {
  scale: number;
  x: number;
  y: number;
}

interface Size {
  width: number;
  height: number;
}

interface Point {
  x: number;
  y: number;
}

export const FITTED: ZoomView = { scale: 1, x: 0, y: 0 };
export const MAX_ZOOM = 6;
/** What a double tap enlarges to. */
export const CLOSER = 2.5;

const within = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value)) || 0;

/** Keeps the photo from leaving the view. */
function inside({ scale, x, y }: ZoomView, room: Size): ZoomView {
  return {
    scale,
    x: within(x, ((scale - 1) * room.width) / 2),
    y: within(y, ((scale - 1) * room.height) / 2),
  };
}

/** Enlarges to `scale`. What is under the finger or the pointer stays there. */
export function zoomedTo(view: ZoomView, scale: number, at: Point, room: Size): ZoomView {
  const next = Math.min(MAX_ZOOM, Math.max(1, scale));
  // Points are measured from the middle, where the photo is scaled around.
  const [x, y] = [at.x - room.width / 2, at.y - room.height / 2];
  const factor = next / view.scale;
  return inside({ scale: next, x: x - (x - view.x) * factor, y: y - (y - view.y) * factor }, room);
}

export const moved = (view: ZoomView, by: Point, room: Size): ZoomView =>
  inside({ scale: view.scale, x: view.x + by.x, y: view.y + by.y }, room);
