/**
 * Where the centre of a plaque goes so that the whole plaque stays on screen: `x` is where the
 * house is, `width` the plaque's own width, `marginPx` the gap kept to the viewport edge. A view
 * too narrow for the plaque puts it in the middle.
 */
export function keepPlaqueOnScreen(
  x: number,
  width: number,
  viewWidth: number,
  marginPx: number,
): number {
  const half = width / 2 + marginPx;
  if (viewWidth <= half * 2) return viewWidth / 2;
  return Math.min(Math.max(x, half), viewWidth - half);
}
