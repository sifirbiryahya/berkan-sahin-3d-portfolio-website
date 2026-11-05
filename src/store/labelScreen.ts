import { mapHouses, type HouseId } from "@/config/routes";

/**
 * Where each house's label belongs on screen, written by the 3D scene every frame and read by the
 * DOM labels in `src/components/scene` (docs/adr/0009). It is a plain mutable object plus a
 * listener list, not a zustand store: it changes 60 times a second, and React must not re-render
 * for it. Listeners write `transform` styles directly.
 */
export interface LabelPlacement {
  /** CSS pixels from the left / top of the scene's view. */
  x: number;
  y: number;
  /** False while the anchor is behind the camera or the scene is not drawing. */
  visible: boolean;
}

export type LabelFrame = Record<HouseId, LabelPlacement>;

export type LabelListener = (frame: LabelFrame) => void;

function emptyFrame(): LabelFrame {
  return mapHouses(() => ({ x: 0, y: 0, visible: false }));
}

const frame: LabelFrame = emptyFrame();
const listeners = new Set<LabelListener>();

/** The latest placements (the same object every time: do not keep it across frames). */
export function getLabelFrame(): LabelFrame {
  return frame;
}

/** Called by the scene after it wrote the new placements into `getLabelFrame()`. */
export function publishLabelFrame(): void {
  for (const listener of listeners) listener(frame);
}

export function subscribeLabelFrame(listener: LabelListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Hides every label (the scene stopped drawing) and tells the listeners. */
export function hideLabels(): void {
  for (const placement of Object.values(frame)) placement.visible = false;
  publishLabelFrame();
}
