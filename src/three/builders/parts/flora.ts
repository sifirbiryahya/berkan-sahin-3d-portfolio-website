import { degToRad } from "@/lib/geometry";
import type { BufferGeometry } from "three";

import { HOUSE, type HousePalette } from "@/config/builders";
import { HOUSE_FLORA } from "@/config/flora";

import { paint } from "@/three/geometry/attributes";
import type { MeshBatch } from "@/three/geometry/batch";
import { between, type Random } from "@/three/geometry/rng";
import { icosphereGeometry, place, placementMatrix } from "@/three/geometry/shapes";

import { frontWallMatrix } from "./door";
import { block } from "./style";
import { windowCenters } from "./wall";
import { roseBloom } from "../flowers/rose";

/** Leaf lumps and blossoms are plain icosahedra: 20 triangles each. */
const LUMP_DETAIL = 0;
/** A leaf strip sits this share of its height above the top of its box. */
const LEAF_RISE = 1 / 2 / 2;
const { storeyHeight: STOREY, plinth: PLINTH, window: WINDOW } = HOUSE;
/** Ivy starts a little above the plinth. */
const IVY_FOOT = PLINTH.height + HOUSE_FLORA.ivy.footLift;
const { underJetty: UNDER_JETTY, sideAhead: SIDE_COLUMN_AHEAD } = HOUSE_FLORA.ivy;

export interface HouseFloraSpec {
  width: number;
  depth: number;
  floors: number;
  /** How far the upper floor leans over the front (0 = flat front). */
  overhang: number;
  random: Random;
}

interface Column {
  /** Where the column stands on the wall surface, and which way the wall faces. */
  x: number;
  z: number;
  normal: "x" | "z";
  /** +1 or -1: which side the wall faces along its normal axis. */
  facing: 1 | -1;
  /** The tallest the column may climb (the front is cut under a jetty). */
  maxHeight: number;
}

function ivyColumns(spec: HouseFloraSpec, count: number): Column[] {
  const { width, depth, floors, overhang } = spec;
  const { cornerInset } = HOUSE_FLORA.ivy;
  const wallTop = floors * STOREY;
  const frontCap = overhang > 0 ? STOREY - UNDER_JETTY : wallTop;
  const front = (side: 1 | -1): Column => ({
    x: side * (width / 2 - cornerInset),
    z: depth / 2,
    normal: "z",
    facing: 1,
    maxHeight: frontCap,
  });
  const lateral = (side: 1 | -1, ahead: number): Column => ({
    x: (side * width) / 2,
    z: depth / 2 - ahead,
    normal: "x",
    facing: side,
    maxHeight: wallTop,
  });
  const all = [
    front(-1),
    front(1),
    lateral(1, SIDE_COLUMN_AHEAD),
    lateral(-1, SIDE_COLUMN_AHEAD),
    lateral(1, depth / 2),
    lateral(-1, depth / 2),
  ];
  return all.slice(0, count);
}

/**
 * Ivy: columns of flattened leaf lumps climbing the walls from the foot, some sprawling sideways.
 * The lumps go into `leaves` (merged into the wall mesh after the baked occlusion, so they do not
 * add cut triangles).
 */
export function addIvy(leaves: BufferGeometry[], spec: HouseFloraSpec, count: number): void {
  const { radius, thickness, colors, lift, columnHeight, lumpsPerColumn, sprawl, sprawlWidth } =
    HOUSE_FLORA.ivy;
  for (const column of ivyColumns(spec, count)) {
    const lumps = Math.round(between(spec.random, lumpsPerColumn.min, lumpsPerColumn.max));
    const height = Math.min(
      between(spec.random, columnHeight.min, columnHeight.max),
      column.maxHeight - IVY_FOOT,
    );
    for (let k = 0; k < lumps; k += 1) {
      const size = between(spec.random, radius.min, radius.max);
      const y = IVY_FOOT + (height * k) / Math.max(1, lumps - 1);
      const sideways = spec.random() < sprawl ? between(spec.random, -sprawlWidth, sprawlWidth) : 0;
      const stand = lift + size * thickness;
      const at =
        column.normal === "z"
          ? { x: column.x + sideways, y, z: column.z + stand }
          : { x: column.x + column.facing * stand, y, z: column.z + sideways };
      const lump = place(icosphereGeometry(size, LUMP_DETAIL), {
        position: at,
        scale: column.normal === "z" ? { x: 1, y: 1, z: thickness } : { x: thickness, y: 1, z: 1 },
      });
      const color = colors[Math.floor(spec.random() * colors.length)] ?? colors[0];
      leaves.push(paint(lump, color));
    }
  }
}

/**
 * A flower box under every window of the front wall: the box goes into `timber`, the leaves and
 * blossoms into `leaves`. The boxes follow the windows of `addWall` (same centres), and the upper
 * floors lean out with the jetty like their wall does.
 */
export function addWindowBoxes(
  timber: MeshBatch,
  leaves: BufferGeometry[],
  spec: HouseFloraSpec,
  palette: HousePalette,
): void {
  const { box } = HOUSE_FLORA;
  const { sill } = WINDOW;
  const boxWidth = WINDOW.width + box.overhang * 2;
  for (let storey = 0; storey < spec.floors; storey += 1) {
    const lean = storey > 0 ? spec.overhang : 0;
    const frame = frontWallMatrix(spec.depth, storey * STOREY, lean);
    for (const u of windowCenters(spec.width, storey === 0)) {
      const top = WINDOW.sillHeight - sill.height;
      timber.add(
        block({
          size: { x: boxWidth, y: box.height, z: box.depth },
          at: { x: u, y: top - box.height / 2, z: box.depth / 2 },
          surface: "timber",
          color: palette.timber,
          omit: ["nz", "ny"],
        }),
        frame,
      );
      const leaf = place(icosphereGeometry(box.leaf.height / 2, LUMP_DETAIL), {
        position: { x: u, y: top + box.leaf.height * LEAF_RISE, z: box.depth / 2 },
        scale: { x: boxWidth / box.leaf.height, y: 1, z: box.depth / box.leaf.height },
      });
      leaves.push(
        paint(leaf, spec.random() < 1 / 2 ? box.leaf.color : box.leaf.colorLight).applyMatrix4(
          frame,
        ),
      );
      const { count, radius, colors, tiltDeg } = box.blossoms;
      for (let i = 0; i < count; i += 1) {
        const x = u + ((i + 1 / 2) / count - 1 / 2) * boxWidth * box.blossomSpread;
        const color = colors[Math.floor(spec.random() * colors.length)] ?? colors[0];
        // A rose opens along +y: tipped towards +z it looks out of the wall.
        const blossom = place(
          roseBloom({
            radius,
            color,
            detail: "far",
            phase: spec.random() * Math.PI * 2,
            twoSided: true,
          }),
          {
            rotation: { x: degToRad(tiltDeg), y: 0, z: 0 },
            position: { x, y: top + box.leaf.height * LEAF_RISE, z: box.depth / 2 },
          },
        );
        leaves.push(blossom.applyMatrix4(frame));
      }
    }
  }
}

/** The matrix that places a hanging lantern on the wall surface of the front, at a corner. */
export function cornerLanternMatrix(
  spec: HouseFloraSpec,
  side: 1 | -1,
): ReturnType<typeof placementMatrix> {
  const { cornerHeight, cornerInset } = HOUSE.wallLantern;
  return placementMatrix({
    position: { x: side * (spec.width / 2 - cornerInset), y: cornerHeight, z: spec.depth / 2 },
  });
}
