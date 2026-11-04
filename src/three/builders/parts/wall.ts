import { Color, type Matrix4 } from "three";

import { BUILDER_COLORS, GLASS_BRIGHTNESS, HOUSE, type HousePalette } from "@/config/builders";

import { paint } from "@/three/geometry/attributes";
import type { MeshBatch } from "@/three/geometry/batch";
import { between, type Random } from "@/three/geometry/rng";
import { place, quadGeometry } from "@/three/geometry/shapes";

import { block } from "./style";

/**
 * One wall seen in its own frame: x runs along the wall (centred), y is the height above the
 * storey's floor, z points out of the wall surface. `matrix` carries that frame into the house.
 */
export interface WallSpec {
  length: number;
  matrix: Matrix4;
  /** 0 = ground storey. */
  storey: number;
  /** The front wall of the ground storey: it holds the door. */
  hasDoor: boolean;
  /** The upper floor leans over the ground floor (a rail is drawn at its foot). */
  jettied: boolean;
  palette: HousePalette;
  random: Random;
}

export interface WallBatches {
  timber: MeshBatch;
  walls: MeshBatch;
  glass: MeshBatch;
}

/** A stretch of the wall (centre and half width) that beams must keep clear. */
interface Opening {
  center: number;
  half: number;
}

const { window: WINDOW, timber: BEAM, door: DOOR, plinth: PLINTH } = HOUSE;
const WINDOW_HALF_SPAN = WINDOW.width / 2 + WINDOW.frameWidth + WINDOW.shutterWidth;
const DOOR_HALF_SPAN = DOOR.width / 2 + DOOR.postWidth;
/** A window next to the door is dropped when it would touch the door frame. */
const DOOR_WINDOW_CLEARANCE = DOOR_HALF_SPAN + WINDOW_HALF_SPAN;
const HALF = 1 / 2;
const HIDDEN_BACK = ["nz"] as const;
const HIDDEN_STUD_ENDS = ["nz", "py", "ny"] as const;

/** Centres of the windows along a wall (evenly spaced; none that would crowd the door). */
export function windowCenters(length: number, hasDoor: boolean): number[] {
  const count = Math.max(1, Math.floor(length / WINDOW.spacing));
  const centres: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const u = ((i + HALF) * length) / count - length / 2;
    if (hasDoor && Math.abs(u) < DOOR_WINDOW_CLEARANCE) continue;
    centres.push(u);
  }
  return centres;
}

const glowColor = new Color();

function addGlass(
  spec: WallSpec,
  batches: WallBatches,
  u: number,
  centerY: number,
  width: number,
  height: number,
): void {
  const brightness = between(spec.random, GLASS_BRIGHTNESS.min, GLASS_BRIGHTNESS.max);
  glowColor.set(BUILDER_COLORS.glow).multiplyScalar(brightness);
  const pane = place(quadGeometry(width, height), {
    position: { x: u, y: centerY, z: WINDOW.glassInset },
  });
  batches.glass.add(paint(pane, glowColor), spec.matrix);
}

/** A window: glowing pane, frame and mullions standing proud of the wall, a sill and shutters. */
function addWindow(
  spec: WallSpec,
  batches: WallBatches,
  u: number,
  bottomY: number,
  size: { width: number; height: number },
  shutters: boolean,
): void {
  const { width, height } = size;
  const { frameWidth, frameDepth, sill } = WINDOW;
  const centerY = bottomY + height / 2;
  const timber = (x: number, y: number, w: number, h: number, depth: number) =>
    batches.timber.add(
      block({
        size: { x: w, y: h, z: depth },
        at: { x: u + x, y, z: depth / 2 },
        surface: "timber",
        color: spec.palette.timber,
        omit: HIDDEN_BACK,
      }),
      spec.matrix,
    );

  addGlass(spec, batches, u, centerY, width, height);
  timber(0, bottomY + height + frameWidth / 2, width + frameWidth * 2, frameWidth, frameDepth);
  timber(-(width / 2 + frameWidth / 2), centerY, frameWidth, height, frameDepth);
  timber(width / 2 + frameWidth / 2, centerY, frameWidth, height, frameDepth);
  timber(0, bottomY - sill.height / 2, width + sill.overhang * 2, sill.height, sill.depth);
  timber(0, centerY, WINDOW.mullionWidth, height, WINDOW.mullionDepth);
  timber(0, centerY, width, WINDOW.mullionWidth, WINDOW.mullionDepth);

  if (!shutters) return;
  for (const side of [-1, 1]) {
    batches.walls.add(
      block({
        size: { x: WINDOW.shutterWidth, y: height, z: WINDOW.shutterDepth },
        at: {
          x: u + side * (width / 2 + frameWidth + WINDOW.shutterWidth / 2),
          y: centerY,
          z: WINDOW.shutterDepth / 2,
        },
        surface: "plaster",
        color: spec.palette.shutter,
        omit: HIDDEN_BACK,
      }),
      spec.matrix,
    );
  }
}

/** The small window in a gable triangle, when the triangle is tall and wide enough. */
export function addGableWindow(
  spec: WallSpec,
  batches: WallBatches,
  rise: number,
  span: number,
): void {
  const { width, height, bottomFraction, maxTopFraction, minRise } = HOUSE.gableWindow;
  if (rise < minRise) return;
  const bottom = HOUSE.storeyHeight + rise * bottomFraction;
  const top = bottom + height - HOUSE.storeyHeight;
  const widthAtTop = span * (1 - top / rise);
  if (top > rise * maxTopFraction || widthAtTop < width + WINDOW.frameWidth * 2 + 1) return;
  addWindow(spec, batches, 0, bottom, { width, height }, false);
}

/** Beams, windows and (on the front) the room for the door, for one storey of one wall. */
export function addWall(spec: WallSpec, batches: WallBatches): void {
  const { length, storey } = spec;
  const { beamWidth, beamDepth, railHeight, studSpacing } = BEAM;
  const floor = storey === 0 ? PLINTH.height : 0;
  const hasFootRail = storey === 0 || spec.jettied;
  const low = floor + (hasFootRail ? railHeight : 0);
  const high = HOUSE.storeyHeight - railHeight;
  const centres = windowCenters(length, spec.hasDoor);

  const openings: Opening[] = centres.map((center) => ({ center, half: WINDOW_HALF_SPAN }));
  if (spec.hasDoor) openings.push({ center: 0, half: DOOR_HALF_SPAN });

  const beam = (
    size: { x: number; y: number },
    at: { x: number; y: number },
    rotationZ = 0,
    omit = HIDDEN_BACK as readonly ("nz" | "py" | "ny")[],
  ) =>
    batches.timber.add(
      block({
        size: { ...size, z: beamDepth },
        at: { ...at, z: 0 },
        surface: "timber",
        color: spec.palette.timber,
        rotationZ,
        omit,
      }),
      spec.matrix,
    );

  // Rails along the foot (when the storey has one) and the top of the storey.
  if (hasFootRail) beam({ x: length, y: railHeight }, { x: 0, y: floor + railHeight / 2 });
  beam({ x: length, y: railHeight }, { x: 0, y: HOUSE.storeyHeight - railHeight / 2 });

  // Studs, with a brace in every bay that has no opening.
  const bays = Math.max(1, Math.round(length / studSpacing));
  const first = -length / 2 + beamWidth / 2;
  const step = (length - beamWidth) / bays;
  const height = high - low;
  for (let k = 0; k <= bays; k += 1) {
    const u = first + k * step;
    if (openings.some((o) => Math.abs(u - o.center) < o.half + beamWidth / 2)) continue;
    beam({ x: beamWidth, y: height }, { x: u, y: low + height / 2 }, 0, HIDDEN_STUD_ENDS);
  }
  for (let k = 0; k < bays; k += 1) {
    const center = first + (k + HALF) * step;
    if (openings.some((o) => Math.abs(center - o.center) < o.half + step / 2)) continue;
    const slope = Math.atan2(height, k % 2 === 0 ? step : -step);
    beam(
      { x: beamWidth, y: Math.hypot(step, height) },
      { x: center, y: low + height / 2 },
      slope - Math.PI / 2,
    );
  }

  for (const u of centres) addWindow(spec, batches, u, WINDOW.sillHeight, WINDOW, true);
}
