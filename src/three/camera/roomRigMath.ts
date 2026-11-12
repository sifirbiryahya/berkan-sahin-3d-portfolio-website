/**
 * Pure maths of the room camera's framing (no three.js, so it is unit-tested): the part of the
 * canvas the page's menu leaves free, which the first-person view is centred in
 * (`RoomFpsCameraRig`, docs/adr/0013).
 */

/** The part of the canvas that is not covered by the page's menu, in CSS pixels. */
export interface ViewInsets {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface ViewFrame {
  /** Size of the part that shows the room. */
  width: number;
  height: number;
  /** Where the whole canvas starts, relative to that part (zero or negative). */
  offsetX: number;
  offsetY: number;
}

/**
 * The frame the room is fitted to: the canvas less the insets (never smaller than a share of the
 * canvas, so absurd insets cannot collapse it). The camera renders this frame's view and the canvas
 * around it shows what lies beside (three's view offset with a negative origin).
 */
export function viewFrame(
  width: number,
  height: number,
  insets: ViewInsets,
  minShare: number,
  out: ViewFrame = { width: 0, height: 0, offsetX: 0, offsetY: 0 },
): ViewFrame {
  const frameWidth = Math.max(width - insets.left - insets.right, width * minShare);
  const frameHeight = Math.max(height - insets.top - insets.bottom, height * minShare);
  out.width = frameWidth;
  out.height = frameHeight;
  out.offsetX = -Math.min(insets.left, width - frameWidth);
  out.offsetY = -Math.min(insets.top, height - frameHeight);
  return out;
}
