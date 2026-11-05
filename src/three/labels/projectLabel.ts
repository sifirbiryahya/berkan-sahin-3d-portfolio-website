export interface ScreenPoint {
  x: number;
  y: number;
}

export interface ViewSize {
  width: number;
  height: number;
}

/** Normalised device coordinates (-1..1, y up) to CSS pixels in the view (y down). */
export function ndcToScreen(ndc: ScreenPoint, view: ViewSize): ScreenPoint {
  return {
    x: ((ndc.x + 1) / 2) * view.width,
    y: ((1 - ndc.y) / 2) * view.height,
  };
}

/**
 * Keeps a label inside the view, `marginPx` from every edge, so a house at the edge of the picture
 * still has a label that can be seen and reached. A view smaller than both margins puts it in the
 * middle.
 */
export function clampToViewport(point: ScreenPoint, view: ViewSize, marginPx: number): ScreenPoint {
  return {
    x: clampAxis(point.x, view.width, marginPx),
    y: clampAxis(point.y, view.height, marginPx),
  };
}

/** `ndcToScreen` into an existing object (the frame loop must not allocate). */
export function writeScreen(ndc: ScreenPoint, view: ViewSize, out: ScreenPoint): void {
  out.x = ((ndc.x + 1) / 2) * view.width;
  out.y = ((1 - ndc.y) / 2) * view.height;
}

function clampAxis(value: number, size: number, marginPx: number): number {
  return size <= marginPx * 2 ? size / 2 : Math.min(Math.max(value, marginPx), size - marginPx);
}

/** `clampToViewport`, in place. */
export function clampInPlace(point: ScreenPoint, view: ViewSize, marginPx: number): void {
  point.x = clampAxis(point.x, view.width, marginPx);
  point.y = clampAxis(point.y, view.height, marginPx);
}
