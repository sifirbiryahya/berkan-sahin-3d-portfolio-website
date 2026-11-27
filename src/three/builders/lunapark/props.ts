import { Matrix4, type BufferGeometry } from "three";

import { DISTRICT_MODELS } from "@/config/models";
import { modelSize } from "@/config/roomModels";
import {
  DART_STALL,
  LANTERN,
  LUNAPARK_LANTERNS,
  LUNAPARK_PROP_MODEL,
  LUNAPARK_PROP_STAND_IN,
  LUNAPARK_PROPS,
  LUNAPARK_SIGN_BOARDS,
  LUNAPARK_STACK_TURN_DEG,
  LUNAPARK_STAND_IN_SIDES,
  SIGN_BOARD,
} from "@/config/lunapark/props";
import { GROUND_Y } from "@/config/world";

import { paint } from "@/three/geometry/attributes";
import { instanceMatrix } from "@/three/geometry/instantiate";
import { cylinderGeometry } from "@/three/geometry/shapes";
import type { ModelSet } from "@/three/models/modelSet";

import { addAtlasModel, atlasModelReady } from "../atlasModels";
import { block } from "../parts/style";
import type { LunaparkBatches } from "./batches";
import { beam, bulb, signBulbs, turnedBox } from "./parts";

const HALF = 1 / 2;
const QUARTER_TURN = Math.PI / 2;
/** The inner bulbs span this share of the space between the side walls. */
const INNER_SPAN_SHARE = 0.85;

/**
 * The drums and crates (Poly Haven models of the atlas group `lunapark`): a crate stack is crates
 * one on the other, each turned a little. A model that did not load is replaced by a plain drum
 * or box of its baked size, so the prop's obstacle always blocks something that is drawn.
 */
export function addProps(batches: LunaparkBatches, models?: ModelSet): void {
  for (const prop of LUNAPARK_PROPS) {
    const id = LUNAPARK_PROP_MODEL[prop.kind];
    const size = modelSize(id);
    const ready = atlasModelReady(models, id);
    for (let level = 0; level < prop.stack; level += 1) {
      const matrix = instanceMatrix(
        { x: prop.x, y: GROUND_Y + level * size.height, z: prop.z },
        prop.yawDeg + level * LUNAPARK_STACK_TURN_DEG,
      );
      if (ready && models) {
        addAtlasModel(batches.atlas, models, id, matrix);
      } else if (prop.kind === "drum") {
        const radius = Math.max(size.width, size.depth) * HALF;
        batches.flat.add(
          paint(
            cylinderGeometry(radius, radius, size.height, LUNAPARK_STAND_IN_SIDES.drum),
            LUNAPARK_PROP_STAND_IN.drum,
          ),
          matrix,
        );
      } else {
        batches.flat.add(
          block({
            size: { x: size.width, y: size.height, z: size.depth },
            at: { x: 0, y: size.height * HALF, z: 0 },
            surface: null,
            color: LUNAPARK_PROP_STAND_IN.crate,
            omit: ["ny"],
          }),
          matrix,
        );
      }
    }
  }
}

/**
 * The dart stall: a navy booth open at the front with a counter and a brass foot rail, chrome posts
 * with brass caps, a striped awning and a sign "DART" in bulbs on the roof, and three dartboards on
 * the back wall (the model; a plain disc stands in when it did not load). It faces south, towards
 * the arrival and the camera.
 */
export function addDartStall(batches: LunaparkBatches, models?: ModelSet): void {
  const { x, z, widthM, depthM, wallHeightM, wallM, post, counter, colors } = DART_STALL;
  const backZ = z - depthM * HALF;
  const frontZ = z + depthM * HALF;
  // The back wall and the two side walls.
  batches.flat.add(
    block({
      size: { x: widthM, y: wallHeightM, z: wallM },
      at: { x, y: GROUND_Y + wallHeightM * HALF, z: backZ + wallM * HALF },
      surface: null,
      color: colors.wall,
      omit: ["ny"],
    }),
  );
  for (const side of [-1, 1]) {
    batches.flat.add(
      block({
        size: { x: wallM, y: wallHeightM, z: depthM },
        at: { x: x + side * (widthM * HALF - wallM * HALF), y: GROUND_Y + wallHeightM * HALF, z },
        surface: null,
        color: colors.inside,
        omit: ["ny"],
      }),
    );
    // A chrome post at each front corner with a brass cap.
    const postX = x + side * (widthM * HALF - post.sizeM * HALF);
    batches.metal.add(
      beam(
        { x: postX, y: GROUND_Y, z: frontZ },
        { x: postX, y: GROUND_Y + wallHeightM, z: frontZ },
        post.sizeM,
        colors.post,
      ),
    );
    batches.metal.add(
      block({
        size: { x: post.capM, y: post.capHeightM, z: post.capM },
        at: { x: postX, y: GROUND_Y + wallHeightM + post.capHeightM * HALF, z: frontZ },
        surface: null,
        color: colors.cap,
      }),
    );
  }
  // The counter: a painted front panel, a timber top that overhangs it and a brass foot rail.
  batches.flat.add(
    block({
      size: { x: widthM, y: counter.heightM - counter.topM, z: wallM },
      at: {
        x,
        y: GROUND_Y + (counter.heightM - counter.topM) * HALF,
        z: frontZ - wallM * HALF,
      },
      surface: null,
      color: colors.counterFront,
      omit: ["ny"],
    }),
  );
  batches.timber.add(
    block({
      size: { x: widthM + wallM * 2, y: counter.topM, z: counter.depthM },
      at: {
        x,
        y: GROUND_Y + counter.heightM - counter.topM * HALF,
        z: frontZ - counter.depthM * HALF + wallM,
      },
      surface: "timber",
      color: colors.counter,
    }),
  );
  const railZ = frontZ + counter.rail.sizeM * 2;
  batches.metal.add(
    beam(
      { x: x - widthM * HALF, y: GROUND_Y + counter.rail.y, z: railZ },
      { x: x + widthM * HALF, y: GROUND_Y + counter.rail.y, z: railZ },
      counter.rail.sizeM,
      colors.rail,
    ),
  );
  addAwning(batches);
  addInnerLight(batches, backZ + wallM);
  addDartboards(batches, models, backZ + wallM);
  addDartSign(batches);
}

/** The striped awning on top of the stall: stripes of oxblood and bone along x, a valance hanging on its front and a string of bulbs. */
function addAwning(batches: LunaparkBatches): void {
  const { x, z, widthM, depthM, wallHeightM, roof, colors, edgeBulbs } = DART_STALL;
  const stripeWidth = (widthM + roof.overhangSideM * 2) / roof.stripes;
  const depth = depthM + roof.overhangFrontM;
  const frontZ = z + depthM * HALF + roof.overhangFrontM;
  const left = x - widthM * HALF - roof.overhangSideM;
  for (let i = 0; i < roof.stripes; i += 1) {
    const color = colors.awning[i % colors.awning.length] ?? colors.wall;
    const cx = left + stripeWidth * (i + HALF);
    batches.flat.add(
      block({
        size: { x: stripeWidth, y: roof.thicknessM, z: depth },
        at: {
          x: cx,
          y: GROUND_Y + wallHeightM + roof.thicknessM * HALF,
          z: frontZ - depth * HALF,
        },
        surface: null,
        color,
      }),
    );
    batches.flat.add(
      block({
        size: { x: stripeWidth, y: roof.valanceM, z: roof.thicknessM * HALF },
        at: {
          x: cx,
          y: GROUND_Y + wallHeightM - roof.valanceM * HALF,
          z: frontZ - roof.thicknessM * HALF * HALF,
        },
        surface: null,
        color,
      }),
    );
  }
  for (let i = 0; i < edgeBulbs.count; i += 1) {
    const t = i / (edgeBulbs.count - 1);
    batches.bulbs.add(
      bulb(
        {
          x: left + stripeWidth * roof.stripes * t,
          y: GROUND_Y + wallHeightM - roof.valanceM - edgeBulbs.radiusM,
          z: frontZ - roof.thicknessM * HALF * HALF,
        },
        edgeBulbs.radiusM,
        colors.bulb[i % colors.bulb.length] ?? colors.bulb[0],
      ),
    );
  }
}

/**
 * What lights the inside of the dart stall at night: glowing bulbs under the roof and a glowing
 * brass plate behind each board (the glass batch, so they shine at night and bloom on the high tier).
 */
function addInnerLight(batches: LunaparkBatches, wallFaceZ: number): void {
  const { x, widthM, wallHeightM, boards, colors, inner } = DART_STALL;
  const { bulbs, plate } = inner;
  const board = modelSize(DISTRICT_MODELS.lunaparkProps.dartboard);
  const span = (widthM - DART_STALL.wallM * 2) * HALF;
  for (let i = 0; i < bulbs.count; i += 1) {
    const t = bulbs.count > 1 ? i / (bulbs.count - 1) : HALF;
    batches.bulbs.add(
      bulb(
        {
          x: x + (t * 2 - 1) * span * INNER_SPAN_SHARE,
          y: GROUND_Y + wallHeightM - bulbs.belowRoofM,
          z: wallFaceZ + bulbs.fromBackM,
        },
        bulbs.radiusM,
        colors.bulb[i % colors.bulb.length] ?? colors.bulb[0],
      ),
    );
  }
  const radius = Math.max(board.width, board.height) * HALF * plate.grow;
  for (let i = 0; i < boards.count; i += 1) {
    const disc = paint(
      cylinderGeometry(radius, radius, plate.thicknessM, LUNAPARK_STAND_IN_SIDES.disc),
      plate.color,
    );
    // A disc facing south: a cylinder turned a quarter about x, its back on the wall.
    disc.translate(0, -plate.thicknessM * HALF, 0);
    disc.applyMatrix4(new Matrix4().makeRotationX(QUARTER_TURN));
    disc.translate(
      x + (i - (boards.count - 1) * HALF) * boards.spacingM,
      GROUND_Y + boards.centerY,
      wallFaceZ + plate.offWallM + plate.thicknessM * HALF,
    );
    batches.bulbs.add(disc);
  }
}

/** The dartboards on the back wall (`wallFaceZ` is the wall's inner face): the model, or a plain disc of its size. */
function addDartboards(
  batches: LunaparkBatches,
  models: ModelSet | undefined,
  wallFaceZ: number,
): void {
  const { x, boards, colors } = DART_STALL;
  const id = DISTRICT_MODELS.lunaparkProps.dartboard;
  const size = modelSize(id);
  const ready = atlasModelReady(models, id);
  for (let i = 0; i < boards.count; i += 1) {
    const matrix = instanceMatrix({
      x: x + (i - (boards.count - 1) * HALF) * boards.spacingM,
      y: GROUND_Y + boards.centerY - size.height * HALF,
      z: wallFaceZ + size.depth * HALF + boards.offWallM,
    });
    if (ready && models) {
      addAtlasModel(batches.atlas, models, id, matrix);
    } else {
      // A disc facing south: a cylinder turned a quarter about x, standing at the board's middle.
      const radius = Math.max(size.width, size.height) * HALF;
      const disc = paint(
        cylinderGeometry(radius, radius, size.depth, LUNAPARK_STAND_IN_SIDES.disc),
        colors.board,
      );
      disc.translate(0, -size.depth * HALF, 0);
      disc.applyMatrix4(new Matrix4().makeRotationX(QUARTER_TURN));
      disc.translate(0, size.height * HALF, 0);
      batches.flat.add(disc, matrix);
    }
  }
}

/** The sign "DART" in bulbs on a charcoal board standing on the awning, facing south. */
function addDartSign(batches: LunaparkBatches): void {
  const { x, z, depthM, wallHeightM, roof, signBoard, sign, colors } = DART_STALL;
  const boardY = GROUND_Y + wallHeightM + roof.thicknessM + signBoard.height * HALF;
  const boardZ = z + depthM * HALF - signBoard.thickness * HALF;
  batches.flat.add(
    block({
      size: { x: signBoard.width, y: signBoard.height, z: signBoard.thickness },
      at: { x, y: boardY, z: boardZ },
      surface: null,
      color: colors.board,
    }),
  );
  // Two brass struts hold the board up on the awning.
  for (const side of [-1, 1]) {
    const strutX = x + side * signBoard.width * DART_STALL.strutShare;
    batches.metal.add(
      beam(
        { x: strutX, y: boardY - signBoard.height * HALF, z: boardZ },
        { x: strutX, y: boardY + signBoard.height * HALF, z: boardZ },
        signBoard.thickness * HALF,
        colors.cap,
      ),
    );
  }
  const faceZ = boardZ + signBoard.thickness * HALF + DART_STALL.bulbLiftM;
  for (const part of signBulbs(sign, { x, y: boardY, z: faceZ })) batches.bulbs.add(part);
}

/**
 * The standing lanterns: a brass foot, a chrome post, a cage of four brass rods under a brass cap
 * and an amber bulb inside (it glows at night with the other bulbs).
 */
export function addLanterns(batches: LunaparkBatches): void {
  const { footM, footHeightM, postM, postHeightM, cageM, cageHeightM, capM, capHeightM, colors } =
    LANTERN;
  for (const { x, z } of LUNAPARK_LANTERNS) {
    const postTop = GROUND_Y + footHeightM + postHeightM;
    batches.metal.add(
      block({
        size: { x: footM, y: footHeightM, z: footM },
        at: { x, y: GROUND_Y + footHeightM * HALF, z },
        surface: null,
        color: colors.foot,
        omit: ["ny"],
      }),
    );
    batches.metal.add(
      beam({ x, y: GROUND_Y + footHeightM, z }, { x, y: postTop, z }, postM, colors.post),
    );
    for (const dx of [-1, 1]) {
      for (const dz of [-1, 1]) {
        const rodX = x + dx * cageM * HALF;
        const rodZ = z + dz * cageM * HALF;
        batches.metal.add(
          beam(
            { x: rodX, y: postTop, z: rodZ },
            { x: rodX, y: postTop + cageHeightM, z: rodZ },
            LANTERN.rodM,
            colors.cage,
          ),
        );
      }
    }
    batches.metal.add(
      block({
        size: { x: capM, y: capHeightM, z: capM },
        at: { x, y: postTop + cageHeightM + capHeightM * HALF, z },
        surface: null,
        color: colors.cap,
      }),
    );
    batches.bulbs.add(
      bulb({ x, y: postTop + cageHeightM * HALF, z }, LANTERN.bulbRadiusM, LANTERN.bulbColor),
    );
  }
}

/**
 * The standing A-frame signs: two charcoal boards leaning on each other with a brass bar and amber
 * bulbs along the top, an oxblood stripe across the front. They stand in place of a chalkboard
 * (the Poly Haven chalkboard has two texture sets, which the atlas cannot take).
 */
export function addSignBoards(batches: LunaparkBatches): void {
  const { widthM, heightM, thicknessM, leanRad, colors, topBulbs, stripeHeightM } = SIGN_BOARD;
  const reach = heightM * HALF * Math.sin(leanRad);
  const centerY = heightM * HALF * Math.cos(leanRad);
  const apexY = heightM * Math.cos(leanRad);
  for (const sign of LUNAPARK_SIGN_BOARDS) {
    const parts: BufferGeometry[] = [
      turnedBox(
        { x: widthM, y: heightM, z: thicknessM },
        { x: 0, y: centerY, z: reach },
        { x: -leanRad, y: 0, z: 0 },
        colors.board,
      ),
      turnedBox(
        { x: widthM, y: heightM, z: thicknessM },
        { x: 0, y: centerY, z: -reach },
        { x: leanRad, y: 0, z: 0 },
        colors.board,
      ),
      // The stripe lies a hair in front of the front board.
      turnedBox(
        { x: widthM * SIGN_BOARD.stripeWidthShare, y: stripeHeightM, z: thicknessM * HALF },
        {
          x: 0,
          y: centerY + heightM * SIGN_BOARD.stripeLiftShare,
          z: reach + thicknessM * HALF + SIGN_BOARD.stripeProudM,
        },
        { x: -leanRad, y: 0, z: 0 },
        colors.stripe,
      ),
    ];
    const matrix = instanceMatrix({ x: sign.x, y: GROUND_Y, z: sign.z }, sign.yawDeg);
    for (const part of parts) batches.flat.add(part, matrix);
    batches.metal.add(
      beam(
        { x: -widthM * HALF, y: apexY, z: 0 },
        { x: widthM * HALF, y: apexY, z: 0 },
        SIGN_BOARD.edgeM,
        colors.edge,
      ),
      matrix,
    );
    for (let i = 0; i < topBulbs.count; i += 1) {
      const t = i / (topBulbs.count - 1);
      batches.bulbs.add(
        bulb(
          {
            x: (t - HALF) * widthM * SIGN_BOARD.bulbSpanShare,
            y: apexY + topBulbs.radiusM * 2,
            z: 0,
          },
          topBulbs.radiusM,
          SIGN_BOARD.bulbColor,
        ),
        matrix,
      );
    }
  }
}
