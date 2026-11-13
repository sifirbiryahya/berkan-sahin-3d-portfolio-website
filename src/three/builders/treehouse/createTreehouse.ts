import { Color, Group, Vector3, type BufferGeometry } from "three";

import { BUILDER_COLORS } from "@/config/builders";
import { CROWN } from "@/config/props";
import {
  TREEHOUSE_CABIN,
  TREEHOUSE_COLORS,
  TREEHOUSE_LADDER,
  TREEHOUSE_PLATFORM,
  TREE_CROWN,
  TREE_TRUNK,
} from "@/config/treehouse";
import { degToRad } from "@/lib/geometry";

import { paintBy } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import { mulberry32 } from "@/three/geometry/rng";
import { boxGeometry, cylinderGeometry, place } from "@/three/geometry/shapes";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import { block, styled } from "../parts/style";
import { bar } from "../playground/parts";
import { crownLeaves, smoothBlob } from "../trees/crown";

const SHADOWS = { cast: true, receive: true } as const;
const HALF = 0.5;
const FULL_TURN_DEG = 360;

interface TreehouseBatches {
  wood: MeshBatch;
  roof: MeshBatch;
  leaves: MeshBatch;
  /** The leaves scattered over the crown (two-sided leaf material). */
  crownLeaves: MeshBatch;
  glass: MeshBatch;
  paint: MeshBatch;
}

/** A part built along +x from the trunk's axis, turned to its angle round the trunk. */
function aroundTrunk(geometry: BufferGeometry, angleDeg: number): BufferGeometry {
  return place(geometry, { rotation: { x: 0, y: degToRad(angleDeg), z: 0 } });
}

/** The trunk, flared roots and the branches that carry the crown. */
function addTree(batches: TreehouseBatches): void {
  const { radiusBottom, radiusTop, height, segments, roots, branches, branchRadius } = TREE_TRUNK;
  batches.wood.add(
    styled(
      cylinderGeometry(radiusTop, radiusBottom, height, segments),
      "timber",
      TREEHOUSE_COLORS.bark,
    ),
  );
  for (let i = 0; i < roots.count; i += 1) {
    const root = bar(
      { x: radiusBottom * HALF, y: roots.height, z: 0 },
      { x: radiusBottom + roots.length, y: 0, z: 0 },
      roots.width,
      TREEHOUSE_COLORS.barkDark,
      true,
    );
    batches.wood.add(aroundTrunk(root, (i / roots.count) * FULL_TURN_DEG));
  }
  for (const branch of branches) {
    const limb = bar(
      { x: radiusTop * HALF, y: branch.y, z: 0 },
      { x: branch.length, y: branch.y + branch.rise, z: 0 },
      branchRadius * 2,
      TREEHOUSE_COLORS.bark,
      true,
    );
    batches.wood.add(aroundTrunk(limb, branch.angleDeg));
  }
}

/**
 * The crown: smooth, softly lumpy masses shaded dark below and light on top, with leaves over their
 * surface (docs/adr/0017).
 */
function addCrown(batches: TreehouseBatches): void {
  const { lumps, seed } = TREE_CROWN;
  const random = mulberry32(seed);
  const low = Math.min(...lumps.map((lump) => lump.y - lump.radius));
  const high = Math.max(...lumps.map((lump) => lump.y + lump.radius));
  const colors = { dark: TREEHOUSE_COLORS.leafDark, light: TREEHOUSE_COLORS.leafLight, low, high };
  const blobs = lumps.map((lump) => ({
    center: new Vector3(lump.x, lump.y, lump.z),
    radius: lump.radius,
  }));
  for (const blob of blobs) {
    batches.leaves.add(smoothBlob(blob.radius, CROWN.detail.full, random, colors, blob.center));
  }
  const { dark, light } = CROWN.leafColor;
  const from = new Color(dark);
  const to = new Color(light);
  batches.crownLeaves.add(
    paintBy(crownLeaves(blobs, TREE_CROWN.leaves, CROWN.leafScale, random), (position, out) =>
      out.lerpColors(from, to, Math.min(1, Math.max(0, (position.y - low) / (high - low)))),
    ),
  );
}

/** The platform round the trunk: posts to the ground, the deck and a railing open at the ladder. */
function addPlatform(batches: TreehouseBatches): void {
  const { y, size, thickness, postSize, railing } = TREEHOUSE_PLATFORM;
  const half = size / 2;
  batches.wood.add(
    block({
      size: { x: size, y: thickness, z: size },
      at: { x: 0, y: y - thickness / 2, z: 0 },
      surface: "timber",
      color: TREEHOUSE_COLORS.plank,
    }),
  );
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const corner = { x: sx * (half - postSize / 2), z: sz * (half - postSize / 2) };
      batches.wood.add(
        block({
          size: { x: postSize, y: y - thickness, z: postSize },
          at: { x: corner.x, y: (y - thickness) / 2, z: corner.z },
          surface: "timber",
          color: TREEHOUSE_COLORS.trim,
          omit: ["ny"],
        }),
      );
    }
  }
  const railY = y + railing.height;
  const gap = TREEHOUSE_LADDER.width / 2 + railing.postSize * 2;
  const edges: { from: { x: number; z: number }; to: { x: number; z: number } }[] = [
    { from: { x: -half, z: -half }, to: { x: half, z: -half } },
    { from: { x: -half, z: -half }, to: { x: -half, z: half } },
    { from: { x: half, z: -half }, to: { x: half, z: half } },
    { from: { x: -half, z: half }, to: { x: -gap, z: half } },
    { from: { x: gap, z: half }, to: { x: half, z: half } },
  ];
  for (const edge of edges) {
    batches.wood.add(
      bar(
        { x: edge.from.x, y: railY, z: edge.from.z },
        { x: edge.to.x, y: railY, z: edge.to.z },
        railing.railSize,
        TREEHOUSE_COLORS.trim,
        true,
      ),
    );
    for (let i = 0; i <= railing.postsPerSide; i += 1) {
      const t = i / railing.postsPerSide;
      const x = edge.from.x + (edge.to.x - edge.from.x) * t;
      const z = edge.from.z + (edge.to.z - edge.from.z) * t;
      batches.wood.add(
        block({
          size: { x: railing.postSize, y: railing.height, z: railing.postSize },
          at: { x, y: y + railing.height / 2, z },
          surface: "timber",
          color: TREEHOUSE_COLORS.trim,
          omit: ["ny"],
        }),
      );
    }
  }
}

/** The cabin on the back half of the platform: walls, a gable roof, a door, a window, a flag. */
function addCabin(batches: TreehouseBatches): void {
  const { width, depth, height, offsetZ, windowX, roof, door, window, flag } = TREEHOUSE_CABIN;
  const floor = TREEHOUSE_PLATFORM.y;
  batches.wood.add(
    block({
      size: { x: width, y: height, z: depth },
      at: { x: 0, y: floor + height / 2, z: offsetZ },
      surface: "timber",
      color: TREEHOUSE_COLORS.wall,
      omit: ["ny"],
    }),
  );
  const front = offsetZ + depth / 2;
  // The window in the front wall (glows with the other windows at night) and its frame.
  batches.glass.add(
    block({
      size: { x: window.size, y: window.size, z: window.frame },
      at: { x: windowX, y: floor + window.y, z: front + window.frame / 2 },
      surface: null,
      color: BUILDER_COLORS.glow,
    }),
  );
  // The door in the side wall (+x).
  batches.paint.add(
    block({
      size: { x: window.frame, y: door.height, z: door.width },
      at: { x: width / 2 + window.frame / 2, y: floor + door.height / 2, z: offsetZ },
      surface: null,
      color: door.color,
    }),
  );
  // A gable roof: two slabs meeting over a ridge along x.
  const run = depth / 2 + roof.overhang;
  const slope = Math.atan2(roof.rise, run);
  for (const side of [-1, 1]) {
    const slab = boxGeometry({
      x: width + roof.overhang * 2,
      y: roof.thickness,
      z: Math.hypot(run, roof.rise),
    });
    place(slab, {
      rotation: { x: side * slope, y: 0, z: 0 },
      position: { x: 0, y: floor + height + roof.rise / 2, z: offsetZ + (side * run) / 2 },
    });
    batches.roof.add(styled(slab, "roof", TREEHOUSE_COLORS.roof));
  }
  // A little flag on a pole at the ridge's end.
  const ridgeY = floor + height + roof.rise;
  batches.paint.add(
    styled(
      place(
        cylinderGeometry(flag.poleRadius, flag.poleRadius, flag.poleHeight, flag.poleSegments),
        {
          position: { x: width / 2, y: ridgeY, z: offsetZ },
        },
      ),
      null,
      TREEHOUSE_COLORS.trim,
    ),
  );
  batches.paint.add(
    block({
      size: { x: flag.width, y: flag.height, z: window.frame / 2 },
      at: {
        x: width / 2 + flag.width / 2,
        y: ridgeY + flag.poleHeight - flag.height / 2,
        z: offsetZ,
      },
      surface: null,
      color: TREEHOUSE_COLORS.flag,
    }),
  );
}

/** The rope ladder from the front edge of the platform down to the ground. */
function addLadder(batches: TreehouseBatches): void {
  const { width, rungs, ropeSize, rungSize, lean } = TREEHOUSE_LADDER;
  const top = { y: TREEHOUSE_PLATFORM.y, z: TREEHOUSE_PLATFORM.size / 2 };
  const foot = { y: 0, z: top.z + lean };
  for (const side of [-1, 1]) {
    const x = (side * width) / 2;
    batches.paint.add(
      bar(
        { x, y: foot.y, z: foot.z },
        { x, y: top.y, z: top.z },
        ropeSize,
        TREEHOUSE_COLORS.rope,
        false,
      ),
    );
  }
  for (let i = 1; i <= rungs; i += 1) {
    const t = i / (rungs + 1);
    batches.wood.add(
      block({
        size: { x: width, y: rungSize, z: rungSize },
        at: { x: 0, y: top.y * t, z: foot.z + (top.z - foot.z) * t },
        surface: "timber",
        color: TREEHOUSE_COLORS.trim,
      }),
    );
  }
}

/**
 * The treehouse (`TREEHOUSE`), built at the origin in its own frame (the ladder faces +z): a big
 * tree with a timber cabin on a railed platform in its crown. Merged into five static meshes, one
 * per material: timber (bark, posts, deck, walls), roof tiles, leaves, the glowing window glass
 * and the painted bits (rope, door, flag).
 */
export function createTreehouse(mats: MaterialSet): Group {
  const batches: TreehouseBatches = {
    wood: new MeshBatch(),
    roof: new MeshBatch(),
    leaves: new MeshBatch(),
    crownLeaves: new MeshBatch(),
    glass: new MeshBatch(),
    paint: new MeshBatch(),
  };
  addTree(batches);
  addCrown(batches);
  addPlatform(batches);
  addCabin(batches);
  addLadder(batches);

  const group = new Group();
  group.name = "treehouse";
  group.add(
    batches.wood.toMesh("treehouse:wood", mats.timber, SHADOWS),
    batches.roof.toMesh("treehouse:roof", mats.roof, SHADOWS),
    batches.leaves.toMesh("treehouse:leaves", mats.canopy, SHADOWS),
    batches.crownLeaves.toMesh("treehouse:crown-leaves", mats.leaf, { receive: true }),
    batches.glass.toMesh("treehouse:glass", mats.glass),
    batches.paint.toMesh("treehouse:paint", mats.flat, SHADOWS),
  );
  return group;
}
