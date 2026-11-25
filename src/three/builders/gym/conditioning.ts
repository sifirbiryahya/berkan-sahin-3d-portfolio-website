import type { BufferGeometry } from "three";

import {
  BATTLE_ROPE,
  GYM_FINISH,
  GYM_PLATFORM,
  HEAVY_BAG,
  PLYO_BOXES,
  TRACTOR_TYRE,
  type GymDetail,
} from "@/config/gym";
import { degToRad } from "@/lib/geometry";

import { placementMatrix } from "@/three/geometry/shapes";

import { bar as squareBar } from "../playground/parts";
import type { GymBatches, ItemSink } from "./batches";
import { itemSink } from "./batches";
import { decal, paintedBox, revolve, ringProfile, timberBox, tube } from "./kit";
import { addPost } from "./parts";

const HALF = 1 / 2;
const TAU = Math.PI * 2;

/**
 * The heavy bag: a post on a base plate with an arm over the bag and a gusset under it, a chain
 * (links, or a plain tube on the low tier) and the bag itself with straps round it and a ring on top.
 */
export function addHeavyBag(batches: GymBatches, detail: GymDetail): void {
  const sink = itemSink(batches, HEAVY_BAG.item, GYM_PLATFORM.lift);
  const b = HEAVY_BAG;
  const postX = b.postOffsetX;
  const armBottom = b.armY - b.armSize * HALF;
  addPost(
    sink,
    {
      x: postX,
      z: 0,
      size: b.postSize,
      height: b.armY + b.armSize * HALF,
      color: GYM_FINISH.paint,
    },
    detail,
  );
  const armLength = postX + b.postSize * HALF;
  sink.paint(
    paintedBox(
      { x: armLength, y: b.armSize, z: b.armSize },
      { x: postX + b.postSize * HALF - armLength * HALF, y: b.armY, z: 0 },
      GYM_FINISH.paint,
    ),
  );
  sink.paint(
    squareBar(
      { x: postX - b.postSize * HALF, y: armBottom - b.gusset.lengthM, z: 0 },
      { x: postX - b.postSize * HALF - b.gusset.lengthM, y: armBottom, z: 0 },
      b.gusset.sizeM,
      GYM_FINISH.paint,
      false,
    ),
  );
  const bagTop = b.bag.bottomY + b.bag.heightM;
  // The chain from the arm to the bag: alternating links in two planes, or one tube.
  if (detail.chainLinks > 0) {
    const pitch = (armBottom - bagTop) / detail.chainLinks;
    for (let i = 0; i < detail.chainLinks; i += 1) {
      sink.metal(
        revolve({
          profile: ringProfile(
            b.chain.linkRadiusM,
            b.chain.tubeRadiusM,
            b.chain.tubeRadiusM,
            b.chain.profilePoints,
          ),
          sides: detail.thinSides,
          color: GYM_FINISH.steel,
          axis: i % 2 === 0 ? "x" : "z",
          at: { x: 0, y: armBottom - pitch * (i + HALF), z: 0 },
        }),
      );
    }
  } else {
    sink.metal(
      tube(
        { x: 0, y: bagTop, z: 0 },
        { x: 0, y: armBottom, z: 0 },
        b.chain.tubeRadiusM * 2,
        detail.thinSides,
        GYM_FINISH.steel,
      ),
    );
  }
  // The bag: a rounded cylinder with straps; the ring on top takes the chain.
  const r = b.bag.radiusM;
  const bottom = b.bag.bottomY;
  const bands = Array.from({ length: b.bag.strapBands }, (_, i) => {
    const centre = bottom + b.bag.heightM * ((i + 1) / (b.bag.strapBands + 1));
    return { from: centre - b.bag.strapM * HALF, to: centre + b.bag.strapM * HALF };
  });
  const wall = [
    { r: 0, y: bottom },
    { r: r * b.bag.roundShare, y: bottom },
    { r, y: bottom + b.bag.cornerM },
    ...bands.flatMap((band) => [
      { r, y: band.from, color: b.bagColor },
      { r, y: band.to, color: b.strapColor },
    ]),
    { r, y: bagTop - b.bag.cornerM, color: b.bagColor },
    { r: r * b.bag.roundShare, y: bagTop },
    { r: b.bag.ringRadiusM, y: bagTop },
    { r: 0, y: bagTop, color: GYM_FINISH.steel },
  ];
  sink.paint(revolve({ profile: wall, sides: detail.roundSides, color: b.bagColor }));
  sink.metal(
    revolve({
      profile: [
        { r: 0, y: bagTop },
        { r: b.bag.ringRadiusM, y: bagTop },
        { r: b.bag.ringRadiusM, y: bagTop + b.bag.ringHeightM },
        { r: 0, y: bagTop + b.bag.ringHeightM },
      ],
      sides: detail.thinSides,
      color: GYM_FINISH.steel,
    }),
  );
}

/** Puts a box's parts made round the origin at `position`, turned `yawDeg` about the vertical. */
function stand(
  sink: ItemSink,
  parts: BufferGeometry[],
  position: { x: number; z: number },
  yawDeg: number,
  wood: boolean,
): void {
  const matrix = placementMatrix({
    position: { x: position.x, y: 0, z: position.z },
    rotation: { x: 0, y: degToRad(yawDeg), z: 0 },
  });
  for (const part of parts) {
    part.applyMatrix4(matrix);
    if (wood) sink.wood(part);
    else sink.paint(part);
  }
}

/** Three plyo boxes side by side, each turned a little: timber with dark edges and a hand hole in the front. */
export function addPlyoBoxes(batches: GymBatches, detail: GymDetail): void {
  const sink = itemSink(batches, PLYO_BOXES.item, GYM_PLATFORM.lift);
  const p = PLYO_BOXES;
  const total = p.boxes.reduce((sum, box) => sum + box.widthM, 0) + p.gapM * (p.boxes.length - 1);
  let x = -total * HALF;
  for (const box of p.boxes) {
    x += box.widthM * HALF;
    const wood = [
      timberBox(
        { x: box.widthM, y: box.heightM, z: p.depthM },
        { x: 0, y: box.heightM * HALF, z: 0 },
        p.woodColor,
      ),
    ];
    const paint: BufferGeometry[] = [];
    if (detail.small) {
      const e = p.edgeM;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          paint.push(
            paintedBox(
              { x: e, y: box.heightM, z: e },
              {
                x: sx * (box.widthM * HALF - e * HALF),
                y: box.heightM * HALF,
                z: sz * (p.depthM * HALF - e * HALF),
              },
              p.edgeColor,
            ),
          );
        }
        for (const y of [e * HALF, box.heightM - e * HALF]) {
          paint.push(
            paintedBox(
              { x: box.widthM, y: e, z: e },
              { x: 0, y, z: sx * (p.depthM * HALF - e * HALF) },
              p.edgeColor,
            ),
          );
          paint.push(
            paintedBox(
              { x: e, y: e, z: p.depthM },
              { x: sx * (box.widthM * HALF - e * HALF), y, z: 0 },
              p.edgeColor,
            ),
          );
        }
      }
      paint.push(
        decal(
          { x: p.hole.widthM, y: p.hole.heightM, z: p.hole.depthM },
          { x: 0, y: box.heightM * p.hole.riseShare, z: p.depthM * HALF + p.hole.depthM * HALF },
          GYM_FINISH.rubber,
          "pz",
        ),
      );
    }
    stand(sink, wood, { x, z: 0 }, box.yawDeg, true);
    stand(sink, paint, { x, z: 0 }, box.yawDeg, false);
    x += box.widthM * HALF + p.gapM;
  }
}

/**
 * A battle rope looped round an anchor post: a post on a base plate with a steel ring round it and
 * two ropes (orange and black) that drop from the ring and lie on the floor in waves.
 */
export function addBattleRope(batches: GymBatches, detail: GymDetail): void {
  const sink = itemSink(batches, BATTLE_ROPE.item, GYM_PLATFORM.lift);
  const b = BATTLE_ROPE;
  addPost(
    sink,
    { x: 0, z: 0, size: b.post.size, height: b.post.heightM, color: b.postColor },
    detail,
  );
  sink.metal(
    revolve({
      profile: ringProfile(
        b.ring.radiusM,
        b.ring.tubeRadiusM,
        b.ring.tubeRadiusM,
        b.ring.profilePoints,
      ),
      sides: detail.thinSides,
      color: GYM_FINISH.steel,
      at: { x: 0, y: b.ring.y, z: 0 },
    }),
  );
  const start = b.ring.radiusM + b.ring.tubeRadiusM;
  const segments = detail.ropeSegments;
  b.colors.forEach((color, index) => {
    const lane = (index === 0 ? -1 : 1) * b.rope.spreadM;
    const point = (i: number) => {
      const t = i / segments;
      const drop = Math.max(0, 1 - t / b.rope.dropShare);
      const wave =
        Math.sin(t * b.rope.waves * TAU + index * Math.PI) * Math.min(1, t / b.rope.rampShare);
      return {
        x: start + t * b.rope.lengthM,
        y: b.rope.radiusM + (b.ring.y - b.rope.radiusM) * drop,
        z: lane + wave * b.rope.waveAmplitudeM,
      };
    };
    for (let i = 0; i < segments; i += 1) {
      sink.paint(tube(point(i), point(i + 1), b.rope.radiusM, detail.thinSides, color, true));
    }
  });
}

/** The tractor tyre lying flat: a fat torus (a squashed circle revolved) with a ring of tread lugs. */
export function addTractorTyre(batches: GymBatches, detail: GymDetail): void {
  const sink = itemSink(batches, TRACTOR_TYRE.item, GYM_PLATFORM.lift);
  const t = TRACTOR_TYRE;
  sink.paint(
    revolve({
      profile: ringProfile(t.ringRadiusM, t.halfWidthM, t.halfHeightM, t.profilePoints),
      sides: detail.roundSides,
      color: t.color,
      at: { x: 0, y: t.halfHeightM, z: 0 },
    }),
  );
  const outer = t.ringRadiusM + t.halfWidthM;
  for (let i = 0; i < detail.lugs; i += 1) {
    const angle = (i / detail.lugs) * TAU;
    const lug = paintedBox(
      { x: t.lug.heightM, y: t.lug.lengthM, z: t.lug.widthM },
      { x: 0, y: 0, z: 0 },
      t.lugColor,
    );
    lug.applyMatrix4(
      placementMatrix({
        position: {
          x: Math.cos(angle) * (outer + t.lug.heightM * HALF - t.lug.sinkM),
          y: t.halfHeightM,
          z: Math.sin(angle) * (outer + t.lug.heightM * HALF - t.lug.sinkM),
        },
        rotation: { x: 0, y: -angle, z: 0 },
      }),
    );
    sink.paint(lug);
  }
}
