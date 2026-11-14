import {
  GARDEN_BRIDGE,
  GARDEN_POND,
  GARDEN_STREAM,
  GARDEN_WATER,
  streamRuns,
  type Oval,
  type StoneEdge,
} from "@/config/garden";

import { between, mulberry32 } from "@/three/geometry/rng";
import { icosphereGeometry, place } from "@/three/geometry/shapes";

import { disc, petalFan } from "../flowers/parts";
import { block, styled } from "../parts/style";
import { bar } from "../playground/parts";
import type { GardenBatches } from "./batches";
import { flatQuad, ovalEdge, ovalSheet, ovalSpot, stoneBlock } from "./parts";

const HALF = 0.5;

/** The pond's lily pads (some with a flower) and rocks. */
function addPondLife(batches: GardenBatches): void {
  const { lilies, rocks, oval } = GARDEN_POND;
  const lilyRandom = mulberry32(lilies.seed);
  const surface = GARDEN_WATER.lift + lilies.padLift;
  for (let i = 0; i < lilies.pads; i += 1) {
    const spot = ovalSpot(oval, lilies.keepIn, lilyRandom);
    const radius = between(lilyRandom, lilies.padRadius.min, lilies.padRadius.max);
    batches.flat.add(
      disc(radius, lilies.padSides, surface, lilies.padColor).translate(spot.x, 0, spot.z),
    );
    if (i >= lilies.flowers) continue;
    const color = lilies.flowerColors[i % lilies.flowerColors.length];
    if (color === undefined) throw new Error("GARDEN_POND.lilies has no flower colours");
    batches.petals.add(
      petalFan(lilies.flowerPetals, lilies.flowerRadius, color, lilies.flowerShade).translate(
        spot.x,
        surface + lilies.flowerLift,
        spot.z,
      ),
    );
  }
  const rockRandom = mulberry32(rocks.seed);
  for (let i = 0; i < rocks.count; i += 1) {
    const spot = ovalSpot(oval, rocks.keepIn, rockRandom);
    const radius = between(rockRandom, rocks.radius.min, rocks.radius.max);
    const rock = place(icosphereGeometry(radius, 0), {
      position: { x: spot.x, y: GARDEN_WATER.lift, z: spot.z },
      rotation: { x: 0, y: rockRandom() * Math.PI * 2, z: 0 },
      scale: { x: 1, y: rocks.squash, z: 1 },
    });
    const color = rocks.colors[i % rocks.colors.length];
    if (color === undefined) throw new Error("GARDEN_POND.rocks has no colours");
    batches.stone.add(styled(rock, "stone", color));
  }
}

/** Is a point of a shore ring where the stream runs in or out (no stone there)? */
function atStreamMouth(edge: StoneEdge, point: { x: number; z: number }): boolean {
  const { z, width, fromX, toX, mouthMargin } = GARDEN_STREAM;
  return (
    Math.abs(point.z - z) < width / 2 + edge.width &&
    point.x > fromX - mouthMargin &&
    point.x < toX + mouthMargin
  );
}

/** The water of an oval and the stone blocks round its shore (but not across the stream's mouth). */
function addOval(batches: GardenBatches, oval: Oval, edge: StoneEdge): void {
  batches.flat.add(ovalSheet(oval, GARDEN_WATER.lift, GARDEN_WATER.color));
  for (const piece of ovalEdge(oval, edge, (point) => atStreamMouth(edge, point))) {
    batches.stone.add(piece);
  }
}

/** Stone strips along both banks of the stream, except under the bridge. */
function addBanks(batches: GardenBatches): void {
  const { z, width, bank } = GARDEN_STREAM;
  for (const side of [-1, 1]) {
    for (const run of streamRuns()) {
      if (run.to - run.from < bank.minLength) continue;
      batches.stone.add(
        stoneBlock(
          { x: run.to - run.from, y: bank.height, z: bank.width },
          { x: (run.from + run.to) * HALF, z: z + side * (width / 2 + bank.offset) },
          0,
          GARDEN_WATER.stone,
        ),
      );
    }
  }
}

/** The flat-decked bridge over the stream: boards, four posts and an arched rail on each side. */
function addBridge(batches: GardenBatches): void {
  const { x, width, length, deckHeight, boards, rail } = GARDEN_BRIDGE;
  const z = GARDEN_STREAM.z;
  const boardDepth = (length - boards.gap * (boards.count - 1)) / boards.count;
  for (let i = 0; i < boards.count; i += 1) {
    batches.timber.add(
      block({
        size: { x: width, y: deckHeight, z: boardDepth },
        at: {
          x,
          y: deckHeight / 2,
          z: z - length / 2 + boardDepth / 2 + i * (boardDepth + boards.gap),
        },
        surface: "timber",
        color: i % 2 === 0 ? boards.color : boards.colorDark,
        omit: ["ny"],
      }),
    );
  }
  const railTop = deckHeight + rail.postHeight;
  const reach = length / 2 - rail.postSize / 2;
  for (const side of [-1, 1]) {
    const across = x + side * (width / 2 - rail.postSize / 2);
    for (const end of [-1, 1]) {
      batches.timber.add(
        block({
          size: { x: rail.postSize, y: rail.postHeight, z: rail.postSize },
          at: { x: across, y: deckHeight + rail.postHeight / 2, z: z + end * reach },
          surface: "timber",
          color: rail.color,
          omit: ["ny"],
        }),
      );
    }
    const arc = (t: number) => ({
      z: z - reach + t * reach * 2,
      y: railTop + Math.sin(t * Math.PI) * rail.rise,
    });
    for (let i = 0; i < rail.pieces; i += 1) {
      const from = arc(i / rail.pieces);
      const to = arc((i + 1) / rail.pieces);
      batches.timber.add(
        bar(
          { x: across, y: from.y, z: from.z },
          { x: across, y: to.y, z: to.z },
          rail.size,
          rail.color,
          true,
        ),
      );
    }
    for (let i = 1; i <= rail.balusters; i += 1) {
      const top = arc(i / (rail.balusters + 1));
      const height = top.y - deckHeight;
      batches.timber.add(
        block({
          size: { x: rail.balusterSize, y: height, z: rail.balusterSize },
          at: { x: across, y: deckHeight + height / 2, z: top.z },
          surface: "timber",
          color: rail.color,
          omit: ["ny"],
        }),
      );
    }
  }
}

/** The stream's sheet of water (a little above the ponds', where they meet it). */
function addStream(batches: GardenBatches): void {
  const { z, width, fromX, toX, lift } = GARDEN_STREAM;
  batches.flat.add(
    flatQuad(
      { minX: fromX, maxX: toX, minZ: z - width / 2, maxZ: z + width / 2 },
      GARDEN_WATER.lift + lift,
      GARDEN_WATER.color,
    ),
  );
}

/** The pond, the stream, the basin at its end and the bridge over it, in steps. */
export function waterSteps(batches: GardenBatches): (() => void)[] {
  return [
    () => addOval(batches, GARDEN_POND.oval, GARDEN_POND.edge),
    () => addPondLife(batches),
    () => {
      addStream(batches);
      addOval(batches, GARDEN_STREAM.basin.oval, GARDEN_STREAM.basin.edge);
      addBanks(batches);
    },
    () => addBridge(batches),
  ];
}
