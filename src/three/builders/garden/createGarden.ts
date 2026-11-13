import { Group, type BufferGeometry } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

import { SUNFLOWER_PETALS } from "@/config/flowers";
import {
  BED_ROSE,
  BIRD_BATH,
  GARDEN,
  GARDEN_COLORS,
  GARDEN_HEDGE,
  GARDEN_PATH,
  ROSE_ARCH,
  ROSE_BEDS,
  SUNFLOWERS,
  roseBedCenters,
} from "@/config/garden";
import { degToRad } from "@/lib/geometry";

import { paint, prepare } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import { between, mulberry32, spread, type Random } from "@/three/geometry/rng";
import { cylinderGeometry, place } from "@/three/geometry/shapes";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import { block, styled } from "../parts/style";
import { bar } from "../playground/parts";
import { petalRing, roseBloom, roseBushParts, roseLeaf } from "../flowers/rose";

const SHADOWS = { cast: true, receive: true } as const;
const HALF = 0.5;
const FULL_TURN = Math.PI * 2;

/** The batches the garden is merged into (one draw call each; the stones share the paint). */
interface GardenBatches {
  /** The hedge (faceted foliage, casts shadows). */
  leaves: MeshBatch;
  /** The roses' stems and leaves (two-sided leaf material; thin, so they do not cast). */
  roseLeaves: MeshBatch;
  paint: MeshBatch;
  stone: MeshBatch;
  petals: MeshBatch;
}

/** The box hedge round the inside square, cut into slightly uneven blocks; a gap at the front. */
function addHedge(batches: GardenBatches, random: Random): void {
  const { width, depth } = GARDEN;
  const { height, thickness, gapWidth, blockLength, jitter } = GARDEN_HEDGE;
  const runs: { from: number; to: number; fixed: number; alongX: boolean }[] = [
    {
      from: -width / 2 - thickness,
      to: width / 2 + thickness,
      fixed: -depth / 2 - thickness / 2,
      alongX: true,
    },
    { from: -depth / 2, to: depth / 2, fixed: -width / 2 - thickness / 2, alongX: false },
    { from: -depth / 2, to: depth / 2, fixed: width / 2 + thickness / 2, alongX: false },
    {
      from: -width / 2 - thickness,
      to: -gapWidth / 2,
      fixed: depth / 2 + thickness / 2,
      alongX: true,
    },
    {
      from: gapWidth / 2,
      to: width / 2 + thickness,
      fixed: depth / 2 + thickness / 2,
      alongX: true,
    },
  ];
  let index = 0;
  for (const run of runs) {
    const count = Math.max(1, Math.round((run.to - run.from) / blockLength));
    const length = (run.to - run.from) / count;
    for (let i = 0; i < count; i += 1) {
      const middle = run.from + (i + HALF) * length;
      const tall = height * (1 + (random() - HALF) * 2 * jitter);
      const size = run.alongX
        ? { x: length, y: tall, z: thickness }
        : { x: thickness, y: tall, z: length };
      const at = run.alongX
        ? { x: middle, y: tall / 2, z: run.fixed }
        : { x: run.fixed, y: tall / 2, z: middle };
      const color = index % 2 === 0 ? GARDEN_COLORS.hedge : GARDEN_COLORS.hedgeLight;
      // A clipped box hedge: rounded edges, smooth shading (docs/adr/0017); the blocks overlap a
      // little so the seams soften.
      const grow = 1 + GARDEN_HEDGE.overlap;
      const rounded = new RoundedBoxGeometry(
        size.x * (run.alongX ? grow : 1),
        size.y,
        size.z * (run.alongX ? 1 : grow),
        GARDEN_HEDGE.round.segments,
        Math.min(GARDEN_HEDGE.round.radius, size.y / 2, thickness / 2),
      );
      batches.leaves.add(paint(place(prepare(rounded), { position: at }), color));
      index += 1;
    }
  }
}

/** The four rose beds: a stone kerb, soil and rows of rose bushes in one colour each. */
function addBeds(batches: GardenBatches): void {
  const { width, depth, kerbHeight, rows, perRow, colors, soil, bushSpread } = ROSE_BEDS;
  roseBedCenters().forEach((centre, bedIndex) => {
    batches.stone.add(
      block({
        size: { x: width, y: kerbHeight, z: depth },
        at: { x: centre.x, y: kerbHeight / 2, z: centre.z },
        surface: "stone",
        color: GARDEN_COLORS.stone,
        omit: ["ny"],
      }),
    );
    batches.paint.add(
      block({
        size: { x: width * soil.x, y: soil.thickness, z: depth * soil.z },
        at: { x: centre.x, y: kerbHeight + soil.thickness / 2, z: centre.z },
        surface: null,
        color: GARDEN_COLORS.soil,
        omit: ["ny"],
      }),
    );
    const bloom = colors[bedIndex % colors.length] ?? colors[0];
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < perRow; column += 1) {
        const x = centre.x + ((column + HALF) / perRow - HALF) * width * bushSpread.x;
        const z = centre.z + ((row + HALF) / rows - HALF) * depth * bushSpread.z;
        const { leaves, blossoms } = roseBushParts(
          BED_ROSE.seed + bedIndex * rows * perRow + row * perRow + column,
          bloom,
          "square",
          BED_ROSE.scale,
        );
        const lift = { position: { x, y: kerbHeight, z } };
        for (const part of leaves) batches.roseLeaves.add(place(part, lift));
        for (const part of blossoms) batches.petals.add(place(part, lift));
      }
    }
  });
}

/**
 * A climbing-rose cluster at a point of the arch: leaves round it and blooms facing out of the arch
 * (+z), a little in front of it.
 */
function addClimbingRose(batches: GardenBatches, random: Random, x: number, y: number, z: number) {
  const { spread: reach, leaves, blooms, bloomRadius, ahead } = ROSE_ARCH.climbers;
  for (let i = 0; i < leaves; i += 1) {
    batches.roseLeaves.add(
      place(roseLeaf(1, "square"), {
        rotation: { x: spread(random, HALF), y: random() * FULL_TURN, z: 0 },
        position: { x: x + spread(random, reach), y: y + spread(random, reach), z },
      }),
    );
  }
  for (let i = 0; i < blooms; i += 1) {
    // A bloom opens along +y: turned a quarter about x it faces out of the arch.
    batches.petals.add(
      place(
        roseBloom({
          radius: between(random, bloomRadius.min, bloomRadius.max),
          color: ROSE_ARCH.bloomColor,
          detail: "square",
          phase: random() * FULL_TURN,
        }),
        {
          rotation: { x: Math.PI / 2 + spread(random, HALF / 2), y: 0, z: spread(random, HALF) },
          position: { x: x + spread(random, reach), y: y + spread(random, reach), z: z + ahead },
        },
      ),
    );
  }
}

/** The arch over the way in: two posts and a curved top, wound with climbing roses. */
function addArch(batches: GardenBatches, random: Random): void {
  const { postSize, height, rise, pieces, depth, climbers } = ROSE_ARCH;
  const half = GARDEN_HEDGE.gapWidth / 2 + postSize / 2;
  const z = GARDEN.depth / 2 + GARDEN_HEDGE.thickness / 2;
  for (const side of [-1, 1]) {
    for (const dz of [-depth / 2, depth / 2]) {
      batches.paint.add(
        block({
          size: { x: postSize, y: height, z: postSize },
          at: { x: side * half, y: height / 2, z: z + dz },
          surface: null,
          color: GARDEN_COLORS.arch,
          omit: ["ny"],
        }),
      );
    }
    for (let i = 0; i < climbers.perPost; i += 1) {
      addClimbingRose(batches, random, side * half, ((i + 1) / (climbers.perPost + 1)) * height, z);
    }
  }
  const curve = (t: number) => ({
    x: -half + t * half * 2,
    y: height + Math.sin(t * Math.PI) * rise,
  });
  for (let i = 0; i < pieces; i += 1) {
    const a = curve(i / pieces);
    const b = curve((i + 1) / pieces);
    for (const dz of [-depth / 2, depth / 2]) {
      batches.paint.add(
        bar(
          { x: a.x, y: a.y, z: z + dz },
          { x: b.x, y: b.y, z: z + dz },
          postSize,
          GARDEN_COLORS.arch,
          false,
        ),
      );
    }
  }
  for (let i = 0; i < climbers.onTop; i += 1) {
    const top = curve((i + HALF) / climbers.onTop);
    addClimbingRose(batches, random, top.x, top.y, z);
  }
}

/** Stepping stones along the cross path (through the way in), skipping the bird bath. */
function addPath(batches: GardenBatches, random: Random): void {
  const { stone, step } = GARDEN_PATH;
  const clearOfBath = BIRD_BATH.bowl.radiusTop + stone.depth / 2;
  const lay = (x: number, z: number, turned: boolean) => {
    const grow = 1 + (random() - HALF) * 2 * stone.jitter;
    const size = turned
      ? { x: stone.depth * grow, y: stone.height, z: stone.width * grow }
      : { x: stone.width * grow, y: stone.height, z: stone.depth * grow };
    batches.stone.add(
      block({
        size,
        at: { x, y: stone.height / 2, z },
        surface: "stone",
        color: random() < HALF ? GARDEN_COLORS.stone : GARDEN_COLORS.stoneDark,
        omit: ["ny"],
      }),
    );
  };
  const reachZ = GARDEN.depth / 2 + GARDEN_HEDGE.thickness;
  for (let z = -GARDEN.depth / 2 + step / 2; z <= reachZ; z += step) {
    if (Math.abs(z) > clearOfBath) lay(0, z, false);
  }
  for (let x = -GARDEN.width / 2 + step / 2; x <= GARDEN.width / 2; x += step) {
    if (Math.abs(x) > clearOfBath) lay(x, 0, true);
  }
}

/** A stone bird bath with water in its bowl. */
function addBirdBath(batches: GardenBatches): void {
  const { base, pillar, bowl, water, segments } = BIRD_BATH;
  const stone = (geometry: BufferGeometry, y: number) =>
    batches.stone.add(
      styled(place(geometry, { position: { x: 0, y, z: 0 } }), "stone", GARDEN_COLORS.stone),
    );
  stone(cylinderGeometry(base.radius, base.radius, base.height, segments), 0);
  stone(cylinderGeometry(pillar.radius, pillar.radius, pillar.height, segments), base.height);
  const bowlY = base.height + pillar.height;
  stone(cylinderGeometry(bowl.radiusTop, bowl.radiusBottom, bowl.height, segments), bowlY);
  batches.paint.add(
    styled(
      place(cylinderGeometry(water.radius, water.radius, water.thickness, segments), {
        position: { x: 0, y: bowlY + bowl.height - water.below, z: 0 },
      }),
      null,
      water.color,
    ),
  );
}

/** Sunflowers in a row along the back hedge, their heads turned to the way in. */
function addSunflowers(batches: GardenBatches, random: Random): void {
  const { count, height, stemRadius, head, leaf, backGap, rowShare, segments, heartAhead } =
    SUNFLOWERS;
  const z = -GARDEN.depth / 2 + head.radius + backGap;
  const tilt = degToRad(head.tiltDeg);
  for (let i = 0; i < count; i += 1) {
    const x = ((i + HALF) / count - HALF) * GARDEN.width * rowShare;
    const tall = between(random, height.min, height.max);
    batches.paint.add(
      styled(
        place(cylinderGeometry(stemRadius, stemRadius, tall, segments.stem), {
          position: { x, y: 0, z },
        }),
        null,
        GARDEN_COLORS.stem,
      ),
    );
    batches.paint.add(
      block({
        size: { x: leaf.size * 2, y: 0.02, z: leaf.size },
        at: { x, y: tall * leaf.heightShare, z },
        surface: null,
        color: GARDEN_COLORS.leafLight,
      }),
    );
    const disc = (radius: number, thickness: number, color: string, ahead: number) =>
      styled(
        place(cylinderGeometry(radius, radius, thickness, segments.head), {
          rotation: { x: Math.PI / 2 - tilt, y: 0, z: 0 },
          position: { x, y: tall, z: z + ahead },
        }),
        null,
        color,
      );
    batches.paint.add(
      disc(head.heart * SUNFLOWERS.discShare, head.thickness, GARDEN_COLORS.sunflowerHeart, 0),
    );
    // The petals round the dark heart, turned with the head.
    batches.petals.add(
      place(petalRing(SUNFLOWER_PETALS, head.radius, GARDEN_COLORS.sunflower), {
        rotation: { x: Math.PI / 2 - tilt, y: 0, z: 0 },
        position: { x, y: tall, z: z + head.thickness / 2 },
      }),
    );
    batches.paint.add(
      disc(head.heart, head.thickness, GARDEN_COLORS.sunflowerHeart, head.thickness * heartAhead),
    );
  }
}

/**
 * The rose garden (`GARDEN`), built in its own frame at the origin: the world build places it at
 * `GARDEN.center`, turned by its yaw. Everything is merged into four static meshes: the hedge
 * (faceted foliage), the roses' stems and leaves (two-sided leaf material), the petals (the roses, the
 * sunflowers' petals; the two-sided petal material) and the painted parts (soil, the arch, the
 * sunflowers' stems and hearts, the water, the kerbs, stepping stones and the bird bath).
 */
export function createGarden(mats: MaterialSet): Group {
  const random = mulberry32(GARDEN_HEDGE.seed);
  // The stones share the painted batch (one draw call fewer; they keep their colours).
  const painted = new MeshBatch();
  const batches: GardenBatches = {
    leaves: new MeshBatch(),
    roseLeaves: new MeshBatch(),
    paint: painted,
    stone: painted,
    petals: new MeshBatch(),
  };
  addHedge(batches, random);
  addBeds(batches);
  addArch(batches, random);
  addPath(batches, mulberry32(GARDEN_PATH.seed));
  addBirdBath(batches);
  addSunflowers(batches, mulberry32(SUNFLOWERS.seed));

  const group = new Group();
  group.name = "garden";
  group.add(
    batches.leaves.toMesh("garden:leaves", mats.canopy, SHADOWS),
    batches.paint.toMesh("garden:paint", mats.flat, SHADOWS),
    batches.roseLeaves.toMesh("garden:rose-leaves", mats.leaf, { receive: true }),
    batches.petals.toMesh("garden:petals", mats.petal, { receive: true }),
  );
  return group;
}
