import { Color, Vector3, type Matrix4 } from "three";

import {
  ROOM_PROPS,
  ROOM_SHELL,
  ROOM_WINDOW,
  type RoomCamera,
  type RoomItem,
  type RoomPreset,
} from "@/config/rooms";

import type { RoomKit } from "./kit";

export type WindowItem = Extract<RoomItem, { kind: "window" }>;

const HALF = 2;
const GLOW_FALLOFF = 2;
const CIRCLE_SEGMENTS = 14;
const FULL_TURN = Math.PI * 2;
/** Layers of the painted scene stand this far apart (metres), nearest last. */
const LAYER = 0.04;
/** Share of the sail's height that the boat's hull sits below the waterline. */
const HULL_DEPTH = 0.12;

/** Shapes of the painted scenery (shares of the sizes they are drawn at). */
const ART = {
  hill: { tip: 0.25, backEdge: 0.35, backHeight: 0.85 },
  cliff: {
    sink: 0.15,
    tip: 0.55,
    back: 0.7,
    backHeight: 0.8,
    houseStart: 0.5,
    houseY: 0.55,
    houseStep: 0.25,
    houseSize: 0.28,
    wallTall: 1.4,
    roofWide: 1.25,
    roofRise: 2.4,
  },
  boat: {
    hullTop: 0.4,
    hullBottom: 0.55,
    mast: 0.05,
    sailTall: 1.1,
    sailReach: 0.5,
    jibReach: 0.4,
    jibTall: 0.85,
  },
  curtainGather: 0.6,
  rodSegments: 6,
} as const;

const sky = new Color();
const seaA = new Color();
const seaB = new Color();
const sunColor = new Color();
const horizonSky = new Color();
const midSky = new Color();
const topSky = new Color();

const { frameWidth, frameDepth, mullion, sill, curtain, view, panes } = ROOM_WINDOW;

/** Where a window's potted plants stand (x along the sill, y up), in the window's frame. */
export function windowPlantSpots(item: WindowItem): { x: number; y: number; z: number }[] {
  // The pots stand at the ends of the sill, so they frame the view instead of covering it.
  const edge = item.width / HALF - ROOM_PROPS.plant.windowMargin;
  return item.plants.map((_, index) => ({
    x: index % HALF === 0 ? edge : -edge,
    y: item.sill + sill.height,
    z: -frameDepth / HALF + sill.depth / HALF,
  }));
}

function buildFrame(kit: RoomKit, item: WindowItem): void {
  const { width, height, sill: sillY } = item;
  const zWall = -frameDepth / HALF;
  const midZ = zWall - frameDepth / HALF + frameDepth / (HALF * HALF);
  const centerY = sillY + height / HALF;
  const color = ROOM_WINDOW.frameColor;

  for (const side of [-1, 1]) {
    kit.box("timber", {
      size: { x: frameWidth, y: height + frameWidth * HALF, z: frameDepth },
      at: { x: (side * (width + frameWidth)) / HALF, y: centerY, z: midZ },
      color,
    });
  }
  for (const level of [-1, 1]) {
    kit.box("timber", {
      size: { x: width + frameWidth * HALF, y: frameWidth, z: frameDepth },
      at: { x: 0, y: centerY + (level * (height + frameWidth)) / HALF, z: midZ },
      color,
    });
  }
  // Mullions divide the opening into panes.
  for (let column = 1; column < panes.columns; column += 1) {
    kit.box("timber", {
      size: { x: mullion, y: height, z: mullion },
      at: { x: -width / HALF + (column * width) / panes.columns, y: centerY, z: zWall - mullion },
      color,
    });
  }
  for (let row = 1; row < panes.rows; row += 1) {
    kit.box("timber", {
      size: { x: width, y: mullion, z: mullion },
      at: { x: 0, y: sillY + (row * height) / panes.rows, z: zWall - mullion },
      color,
    });
  }
  // The sill board juts into the room.
  kit.box("timber", {
    size: { x: width + (frameWidth + sill.overhang) * HALF, y: sill.height, z: sill.depth },
    at: { x: 0, y: sillY + sill.height / HALF - sill.height, z: zWall + sill.depth / HALF },
    color,
  });
}

function buildCurtains(kit: RoomKit, item: WindowItem): void {
  const { width, height, sill: sillY } = item;
  const zWall = -frameDepth / HALF;
  const top = sillY + height + frameWidth + curtain.overhang;
  const drop = top - ROOM_SHELL.wainscot.height;
  const folds = ROOM_WINDOW.curtain.colors.length + 1;
  const foldWidth = curtain.width / folds;
  kit.cylinder("timber", {
    radiusTop: mullion / HALF,
    radiusBottom: mullion / HALF,
    height: width + (curtain.width + frameWidth) * HALF,
    segments: ART.rodSegments,
    at: {
      x: (width + (curtain.width + frameWidth) * HALF) / HALF,
      y: top + mullion,
      z: zWall + curtain.depth,
    },
    rotation: { x: 0, y: 0, z: Math.PI / HALF },
    color: ROOM_WINDOW.frameColor,
  });
  // The rod is a cylinder standing on its foot; turned about z it runs from `at` towards -x.
  for (const side of [-1, 1]) {
    for (let fold = 0; fold < folds; fold += 1) {
      const x =
        side * (width / HALF + frameWidth + curtain.width / HALF) +
        (fold - (folds - 1) / HALF) * foldWidth * ART.curtainGather;
      kit.box("flat", {
        size: { x: foldWidth, y: drop, z: curtain.depth / HALF },
        at: {
          x,
          y: ROOM_SHELL.wainscot.height + drop / HALF,
          z: zWall + curtain.depth / HALF + (fold % HALF) * (curtain.depth / HALF),
        },
        color: ROOM_WINDOW.curtain.colors[fold % ROOM_WINDOW.curtain.colors.length] ?? "#fff",
      });
    }
  }
}

/** Camera position in the window's own frame. */
function cameraInFrame(frame: Matrix4, camera: RoomCamera): Vector3 {
  return new Vector3(camera.position.x, camera.position.y, camera.position.z).applyMatrix4(
    frame.clone().invert(),
  );
}

/** The painted sea, sky, hills, cliff and boat behind the glass. All of it is unlit glass. */
function buildView(kit: RoomKit, item: WindowItem, preset: RoomPreset, close: boolean): void {
  const { width, height, sill: sillY } = item;
  const zWall = -frameDepth / HALF;
  // A room the visitor walks in is looked at from above and from every side: a scene far behind
  // the wall would stick out over it. There it hangs just outside the wall, sized to the window and
  // centred on it (an eye straight in front of the window), instead of following the fixed camera.
  const eye = close
    ? new Vector3(0, sillY + height / HALF, zWall + 1)
    : cameraInFrame(kit.frame, preset.camera);
  const distance = close ? view.close.distance : view.distance;
  const bleed = close ? view.close.bleed : view.bleed;
  const near = Math.max(eye.z - zWall, 1);
  // Seen from the camera, the plane that is `distance` further out is magnified by this much.
  const magnify = (near + distance) / near;
  const zView = zWall - distance;

  const visibleWidth = width * magnify;
  const visibleHeight = height * magnify;
  const centerX = eye.x * (1 - magnify);
  const windowY = sillY + height * view.horizonShare;
  const horizon = eye.y + (windowY - eye.y) * magnify;
  const bottom = eye.y + (sillY - eye.y) * magnify - bleed;
  const top = eye.y + (sillY + height - eye.y) * magnify + bleed;
  const left = centerX - visibleWidth / HALF - bleed;
  const right = centerX + visibleWidth / HALF + bleed;

  const stops = (from: number, to: number, count: number) =>
    Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
  const sunX = centerX + (view.sun.x * visibleWidth) / HALF;
  const sunY = horizon + view.sun.y * visibleHeight;
  const halfSun = view.sun.radius * visibleWidth;
  const halo = view.sun.halo * visibleWidth;

  sunColor.set(preset.view.sun);
  horizonSky.set(preset.view.sky[2]);
  midSky.set(preset.view.sky[1]);
  topSky.set(preset.view.sky[0]);
  seaA.set(preset.view.sea[0]);
  seaB.set(preset.view.sea[1]);

  const columns = Math.round((right - left) / (visibleWidth / view.columns));
  kit.paintedGrid(
    "glass",
    {
      origin: { x: left, y: horizon, z: zView },
      uDir: { x: 1, y: 0, z: 0 },
      vDir: { x: 0, y: 1, z: 0 },
      uStops: stops(0, right - left, columns),
      vStops: stops(0, top - horizon, view.skyRows),
    },
    (position, out) => {
      const t = (position.y - horizon) / (top - horizon);
      sky
        .copy(horizonSky)
        .lerp(midSky, Math.min(1, t * HALF))
        .lerp(topSky, Math.max(0, t * HALF - 1));
      const distance = Math.hypot(position.x - sunX, position.y - sunY);
      const glow = Math.exp(-((distance / halo) ** GLOW_FALLOFF)) * view.sun.haloStrength;
      out.copy(sky).lerp(sunColor, Math.min(1, glow));
    },
  );
  kit.paintedGrid(
    "glass",
    {
      origin: { x: left, y: bottom, z: zView },
      uDir: { x: 1, y: 0, z: 0 },
      vDir: { x: 0, y: 1, z: 0 },
      uStops: stops(0, right - left, columns),
      vStops: stops(0, horizon - bottom, view.seaRows),
    },
    (position, out) => {
      const t = (horizon - position.y) / (horizon - bottom);
      sky.copy(seaA).lerp(seaB, Math.min(1, t));
      const across = (position.x - sunX) / (view.glitter.width * visibleWidth);
      const glitter = Math.exp(-(across * across)) * (1 - t) * view.glitter.strength;
      out.copy(sky).lerp(sunColor, Math.min(1, glitter));
    },
  );

  // The sun itself: a small disc.
  const disc = Array.from({ length: CIRCLE_SEGMENTS }, (_, i): [number, number] => [
    sunX + Math.cos((i / CIRCLE_SEGMENTS) * FULL_TURN) * halfSun,
    sunY + Math.sin((i / CIRCLE_SEGMENTS) * FULL_TURN) * halfSun,
  ]);
  kit.polygon("glass", disc, zView + LAYER, preset.view.sun);

  let layer = LAYER * HALF;
  for (const hill of view.hills) {
    const hx = centerX + (hill.x * visibleWidth) / HALF;
    const hw = (hill.width * visibleWidth) / HALF;
    const hh = hill.height * visibleHeight;
    kit.polygon(
      "glass",
      [
        [hx - hw, horizon],
        [hx + hw, horizon],
        [hx + hw * ART.hill.tip, horizon + hh],
        [hx - hw * ART.hill.backEdge, horizon + hh * ART.hill.backHeight],
      ],
      zView + layer,
      hill.color,
    );
    layer += LAYER;
  }

  const { cliff, boat } = view;
  const cx = centerX + (cliff.x * visibleWidth) / HALF;
  const cw = (cliff.width * visibleWidth) / HALF;
  const ch = cliff.height * visibleHeight;
  kit.polygon(
    "glass",
    [
      [cx - cw, horizon - ch * ART.cliff.sink],
      [cx + cw, horizon - ch * ART.cliff.sink],
      [cx + cw * ART.cliff.tip, horizon + ch],
      [cx - cw * ART.cliff.back, horizon + ch * ART.cliff.backHeight],
    ],
    zView + layer,
    cliff.rock,
  );
  layer += LAYER;
  for (let house = 0; house < cliff.houses; house += 1) {
    const hx = cx - cw * ART.cliff.houseStart + (house * cw) / cliff.houses;
    const hy = horizon + ch * (ART.cliff.houseY - (house % HALF) * ART.cliff.houseStep);
    const size = (ch * ART.cliff.houseSize) / HALF;
    kit.polygon(
      "glass",
      [
        [hx - size, hy],
        [hx + size, hy],
        [hx + size, hy + size * ART.cliff.wallTall],
        [hx - size, hy + size * ART.cliff.wallTall],
      ],
      zView + layer,
      cliff.wall,
    );
    kit.polygon(
      "glass",
      [
        [hx - size * ART.cliff.roofWide, hy + size * ART.cliff.wallTall],
        [hx + size * ART.cliff.roofWide, hy + size * ART.cliff.wallTall],
        [hx, hy + size * ART.cliff.roofRise],
      ],
      zView + layer + LAYER,
      cliff.roof,
    );
  }
  layer += LAYER * HALF;

  const bx = centerX + (boat.x * visibleWidth) / HALF;
  const by = horizon - boat.y * visibleHeight;
  const size = boat.size * visibleWidth;
  kit.polygon(
    "glass",
    [
      [bx - size * ART.boat.hullTop, by - size * HULL_DEPTH],
      [bx + size * ART.boat.hullTop, by - size * HULL_DEPTH],
      [bx + size * ART.boat.hullBottom, by],
      [bx - size * ART.boat.hullBottom, by],
    ],
    zView + layer,
    boat.hull,
  );
  kit.polygon(
    "glass",
    [
      [bx - size * ART.boat.mast, by + size * ART.boat.mast],
      [bx - size * ART.boat.mast, by + size * ART.boat.sailTall],
      [bx - size * ART.boat.sailReach, by + size * ART.boat.mast],
    ],
    zView + layer,
    boat.sail,
  );
  kit.polygon(
    "glass",
    [
      [bx + size * ART.boat.mast, by + size * ART.boat.mast],
      [bx + size * ART.boat.jibReach, by + size * ART.boat.mast],
      [bx + size * ART.boat.mast, by + size * ART.boat.jibTall],
    ],
    zView + layer,
    boat.sail2,
  );
}

/**
 * The window: frame, mullions, sill, curtains and what is seen through it. The offline page
 * pictures get the painted sea far behind the wall; a walkable room (`walkable`) gets a marker
 * instead, where its renderer puts glass that shows the real square outside (docs/adr/0017).
 */
export function buildWindow(
  kit: RoomKit,
  item: WindowItem,
  preset: RoomPreset,
  walkable = false,
): void {
  buildFrame(kit, item);
  if (item.curtains) buildCurtains(kit, item);
  if (walkable) {
    // Just behind the mullions, the size of the opening.
    kit.windowView(
      { x: 0, y: item.sill + item.height / HALF, z: -frameDepth / HALF - mullion * HALF },
      item.width,
      item.height,
    );
  } else {
    buildView(kit, item, preset, false);
  }
}
