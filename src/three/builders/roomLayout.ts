import {
  ROOM_PRESETS,
  ROOM_PROPS,
  ROOM_RENDER,
  ROOM_SHELL,
  ROOM_WINDOW,
  type Place,
  type RoomCamera,
  type RoomItem,
  type RoomPreset,
  type Wall,
  type WallPlace,
} from "@/config/rooms";
import { MODEL_FALLBACK, ROOM_MODEL_WALL_GAP, modelSize } from "@/config/roomModels";
import { degToRad, radToDeg, type Vec3 } from "@/lib/geometry";

import { contactAo } from "@/three/geometry/ao";
import { smoothstep } from "@/three/geometry/math";
import { fbm2D } from "@/three/geometry/noise";
import { between, type Random } from "@/three/geometry/rng";

/**
 * Pure layout logic of the interior rooms: where the wall pieces, posts and props go, what the
 * camera sees, and the checks that keep the left of every picture calm. No three.js here, so it is
 * unit-tested (`roomLayout.test.ts`); `createRoom` and its parts only turn these numbers into meshes.
 */

export interface RoomSize {
  width: number;
  depth: number;
  height: number;
}

const EPSILON = 1e-6;
const HALF = 2;
const FLAT_ITEM_HEIGHT = 0.05;
/** A prop counts as standing on the floor when it is raised less than this. */
const FLOOR_LEVEL = 0.02;
/** Default height (metres) at which a floor prop is projected to test the calm zone. */
const PROP_EYE_HEIGHT = 1;
const BOUNDS_TOLERANCE = 0.01;
/** A parabola through both ends that sags `sag` in the middle: 4 t (1 - t) peaks at 1. */
const PARABOLA = 4;
/** Order of the walls in `wallTone` (the order the shell builds them in). */
const BACK_WALL_INDEX = 0;
const LEFT_WALL_INDEX = 2;

/* ------------------------------------------------------------------------------------------ *
 * Walls
 * ------------------------------------------------------------------------------------------ */

/** The frame of a wall in room space: `u` runs along it, `v` up, `normal` points into the room. */
export interface WallFrame {
  origin: Vec3;
  uDir: Vec3;
  vDir: Vec3;
  normal: Vec3;
  length: number;
}

const UP: Vec3 = { x: 0, y: 1, z: 0 };

export function wallFrame(room: RoomSize, wall: Wall): WallFrame {
  const halfW = room.width / HALF;
  const halfD = room.depth / HALF;
  switch (wall) {
    case "back":
      return {
        origin: { x: -halfW, y: 0, z: -halfD },
        uDir: { x: 1, y: 0, z: 0 },
        vDir: UP,
        normal: { x: 0, y: 0, z: 1 },
        length: room.width,
      };
    case "right":
      return {
        origin: { x: halfW, y: 0, z: -halfD },
        uDir: { x: 0, y: 0, z: 1 },
        vDir: UP,
        normal: { x: -1, y: 0, z: 0 },
        length: room.depth,
      };
    case "left":
      return {
        origin: { x: -halfW, y: 0, z: halfD },
        uDir: { x: 0, y: 0, z: -1 },
        vDir: UP,
        normal: { x: 1, y: 0, z: 0 },
        length: room.depth,
      };
  }
}

/**
 * The front wall of a walkable room (docs/adr/0014): the offline pictures look in through where it
 * would be, so it is not one of the preset walls. Like the others it is seen from inside: `u` runs
 * from its right corner (x = width / 2) to its left, and `normal` points into the room (-z).
 */
export function frontWallFrame(room: RoomSize): WallFrame {
  return {
    origin: { x: room.width / HALF, y: 0, z: room.depth / HALF },
    uDir: { x: -1, y: 0, z: 0 },
    vDir: UP,
    normal: { x: 0, y: 0, z: -1 },
    length: room.width,
  };
}

/** Distance along the front wall (from its `origin`) of the room's x. */
export function frontWallU(room: RoomSize, x: number): number {
  return room.width / HALF - x;
}

/** A stretch along a wall, from `u0` to `u1`. */
export interface WallSpan {
  u0: number;
  u1: number;
}

/** What is left of the stretch `u0`–`u1` once the `spans` are cut out of it, in order. */
export function subtractSpans(u0: number, u1: number, spans: readonly WallSpan[]): WallSpan[] {
  const sorted = [...spans].sort((a, b) => a.u0 - b.u0);
  const left: WallSpan[] = [];
  let cursor = u0;
  for (const span of sorted) {
    if (span.u1 <= cursor + EPSILON || span.u0 >= u1 - EPSILON) continue;
    if (span.u0 > cursor + EPSILON) left.push({ u0: cursor, u1: span.u0 });
    cursor = Math.max(cursor, span.u1);
  }
  if (cursor < u1 - EPSILON) left.push({ u0: cursor, u1 });
  return left;
}

/** Distance along the wall (from its `origin`) of the place `at` (x on the back wall, z on the sides). */
export function wallU(room: RoomSize, wall: Wall, at: number): number {
  switch (wall) {
    case "back":
      return at + room.width / HALF;
    case "right":
      return at + room.depth / HALF;
    case "left":
      return room.depth / HALF - at;
  }
}

/** A point on a wall: `u` along it, `v` up, `out` metres into the room. */
export function wallPoint(room: RoomSize, wall: Wall, u: number, v: number, out = 0): Vec3 {
  const frame = wallFrame(room, wall);
  return {
    x: frame.origin.x + frame.uDir.x * u + frame.normal.x * out,
    y: v,
    z: frame.origin.z + frame.uDir.z * u + frame.normal.z * out,
  };
}

/** Yaw (degrees) of something that stands against `wall` and faces into the room. */
export function wallYawDeg(wall: Wall): number {
  const { normal } = wallFrame({ width: 0, depth: 0, height: 0 }, wall);
  return radToDeg(Math.atan2(normal.x, normal.z));
}

/** A hole in a wall: `u` is its centre along the wall; `sill` the height of its lower edge. */
export interface Opening {
  u: number;
  width: number;
  sill: number;
  height: number;
}

export interface WallRect {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

/**
 * The rectangles of a wall around its openings: full-height pieces between them, a piece under and
 * a piece over each. Throws when an opening leaves the wall or two overlap.
 */
export function wallRects(
  length: number,
  height: number,
  openings: readonly Opening[],
): WallRect[] {
  const sorted = [...openings].sort((a, b) => a.u - b.u);
  const rects: WallRect[] = [];
  let cursor = 0;
  for (const opening of sorted) {
    const u0 = opening.u - opening.width / HALF;
    const u1 = opening.u + opening.width / HALF;
    const top = opening.sill + opening.height;
    if (u0 < cursor - EPSILON || u1 > length + EPSILON) {
      throw new Error("A wall opening overlaps another or leaves the wall");
    }
    if (top > height + EPSILON || opening.sill < 0) {
      throw new Error("A wall opening does not fit the wall height");
    }
    if (u0 > cursor + EPSILON) rects.push({ u0: cursor, u1: u0, v0: 0, v1: height });
    if (opening.sill > EPSILON) rects.push({ u0, u1, v0: 0, v1: opening.sill });
    if (top < height - EPSILON) rects.push({ u0, u1, v0: top, v1: height });
    cursor = u1;
  }
  if (cursor < length - EPSILON) rects.push({ u0: cursor, u1: length, v0: 0, v1: height });
  return rects;
}

/** Sorted, distinct stops from `from` to `to`, with every mark that lies strictly between. */
export function stopsBetween(from: number, to: number, marks: readonly number[]): number[] {
  const inside = marks.filter((mark) => mark > from + EPSILON && mark < to - EPSILON);
  const sorted = [from, ...inside, to].sort((a, b) => a - b);
  return sorted.filter((value, index) => index === 0 || value - (sorted[index - 1] ?? 0) > EPSILON);
}

/** Marks where a falloff of `radius` (from one end of a span) needs vertices. */
export function falloffMarks(
  from: number,
  radius: number,
  steps: readonly number[],
  direction: 1 | -1,
): number[] {
  return [0, ...steps, 1].map((step) => from + direction * radius * step);
}

/** The openings every wall gets from the window items of a preset. */
export function wallOpenings(room: RoomSize, items: readonly RoomItem[]): Record<Wall, Opening[]> {
  const result: Record<Wall, Opening[]> = { back: [], right: [], left: [] };
  for (const item of items) {
    if (item.kind !== "window") continue;
    result[item.place.wall].push({
      u: wallU(room, item.place.wall, item.place.at),
      width: item.width,
      sill: item.sill,
      height: item.height,
    });
  }
  return result;
}

/** Marks every `step` along a span of `length` (vertices for a slowly varying tone). */
export function gridMarks(length: number, step: number): number[] {
  return Array.from(
    { length: Math.max(0, Math.ceil(length / step) - 1) },
    (_, i) => (i + 1) * step,
  );
}

/**
 * Vertical timber posts along a wall: both corners always, then about every `spacing`, not at
 * openings and not on the `clear` spans (a stretch of bare plaster, such as where a projector
 * throws its picture).
 */
export function postPositions(
  length: number,
  spacing: number,
  margin: number,
  size: number,
  openings: readonly Opening[],
  clear: readonly WallSpan[] = [],
): number[] {
  const count = Math.max(1, Math.ceil(length / spacing));
  const positions: number[] = [];
  const half = size / HALF;
  for (let i = 0; i <= count; i += 1) {
    const u = (i * length) / count;
    const corner = i === 0 || i === count;
    const blocked =
      openings.some((opening) => Math.abs(u - opening.u) < opening.width / HALF + margin + half) ||
      clear.some((span) => u + half > span.u0 && u - half < span.u1);
    if (corner || !blocked) positions.push(u);
  }
  return positions;
}

/* ------------------------------------------------------------------------------------------ *
 * Baked occlusion
 * ------------------------------------------------------------------------------------------ */

const { ao } = ROOM_SHELL;

/** Colour multiplier of a floor point: darker along the three walls (the front is open). */
export function floorAo(x: number, z: number, room: RoomSize): number {
  const { radius, strength } = ao.floor;
  const left = x + room.width / HALF;
  const right = room.width / HALF - x;
  const back = z + room.depth / HALF;
  return (
    contactAo(left, radius, strength) *
    contactAo(right, radius, strength) *
    contactAo(back, radius, strength)
  );
}

/** Colour multiplier of a wall point: dark at the floor, under the ceiling and in the corners. */
export function wallAo(u: number, v: number, length: number, height: number): number {
  const corner = Math.min(u, length - u);
  return (
    contactAo(v, ao.wallFoot.radius, ao.wallFoot.strength) *
    contactAo(height - v, ao.wallCeiling.radius, ao.wallCeiling.strength) *
    contactAo(corner, ao.wallCorner.radius, ao.wallCorner.strength)
  );
}

/**
 * Slow value variation of the plaster: a colour multiplier near 1 that wanders over the wall (the
 * `wall` index gives every wall its own pattern), so a wall is not one flat colour.
 */
export function wallTone(u: number, v: number, wall: number): number {
  const { amplitude, scale, octaves, persistence, seed } = ROOM_SHELL.tone;
  const noise = fbm2D(seed + wall, u * scale, v * scale, octaves, persistence);
  const variation = 1 + (noise - 1 / 2) * 2 * amplitude;
  const { dark, from, to } = ROOM_SHELL.calm;
  if (wall === LEFT_WALL_INDEX) return variation * dark;
  if (wall !== BACK_WALL_INDEX) return variation;
  return variation * (dark + (1 - dark) * smoothstep(from, to, u));
}

/** Colour multiplier of a ceiling point: dark along the walls. */
export function ceilingAo(x: number, z: number, room: RoomSize): number {
  const { radius, strength } = ao.ceiling;
  const left = x + room.width / HALF;
  const right = room.width / HALF - x;
  const back = z + room.depth / HALF;
  return (
    contactAo(left, radius, strength) *
    contactAo(right, radius, strength) *
    contactAo(back, radius, strength)
  );
}

/* ------------------------------------------------------------------------------------------ *
 * Items: size, placement, footprints
 * ------------------------------------------------------------------------------------------ */

export interface Size2 {
  width: number;
  depth: number;
}

const STRING_MIN_WIDTH = 0.1;
const LANTERN_WIDTH = 0.4;

/** Footprint of an item: width along its own x, depth along its z (it faces +z). */
export function itemSize(item: RoomItem): Size2 {
  const props = ROOM_PROPS;
  switch (item.kind) {
    case "window":
      return { width: item.width, depth: ROOM_WINDOW.frameDepth };
    case "desk":
      return { width: item.width, depth: props.desk.depth };
    case "chair":
      return item.style === "stool"
        ? { width: props.chair.stool.radius * HALF, depth: props.chair.stool.radius * HALF }
        : { width: props.chair.armchair.width, depth: props.chair.armchair.depth };
    case "bookcase":
      return { width: item.width, depth: props.bookcase.depth };
    case "chest":
      return { width: item.width, depth: props.chest.depth };
    case "rug":
      return { width: item.width, depth: item.depth };
    case "polaroid":
      return { width: item.width, depth: props.polaroid.depth };
    case "banner":
      return { width: item.width, depth: props.banner.depth };
    case "frame":
      return { width: item.width, depth: props.frame.depth };
    case "photoBoard":
      return { width: item.width, depth: props.photoBoard.depth };
    case "photoString":
      return {
        width: Math.max(Math.abs(item.to - item.from), STRING_MIN_WIDTH),
        depth: props.photoString.depth,
      };
    case "mailbox":
      return { width: props.mailbox.width, depth: props.mailbox.depth };
    case "wallLantern":
      return { width: LANTERN_WIDTH, depth: props.wallLantern.depth };
    case "screenCase":
      return { width: item.width + props.screenCase.border * HALF, depth: props.screenCase.depth };
    case "projector":
      return { width: props.projector.footprint, depth: props.projector.footprint };
    case "shipWheel":
      return { width: item.radius * HALF, depth: props.shipWheel.depth };
    case "shipModel":
      return { width: item.length, depth: item.length * props.shipModel.beam };
    case "model": {
      const { width, depth } = modelSize(item.id);
      const scale = item.scale ?? 1;
      return { width: width * scale, depth: depth * scale };
    }
    case "coatStand":
      return props.footprint.coatStand;
    case "globe":
    case "plant":
    case "letterBasket":
    case "floorLantern":
    case "barrel":
    case "crate":
    case "stack":
    case "sack": {
      const footprint = props.footprint[item.kind];
      const scale = "scale" in item ? item.scale : 1;
      return { width: footprint.width * scale, depth: footprint.depth * scale };
    }
  }
}

/** Items that stand on the floor and take up room (rugs lie flat, wall hangings are out of the way). */
export function isStanding(item: RoomItem): boolean {
  switch (item.kind) {
    case "desk":
    case "chair":
    case "bookcase":
    case "globe":
    case "letterBasket":
    case "floorLantern":
    case "barrel":
    case "crate":
    case "stack":
    case "sack":
    case "coatStand":
      return true;
    case "projector":
      return item.mount !== "ceiling";
    case "chest":
    case "plant":
    case "shipModel":
    case "model":
      return item.y < FLOOR_LEVEL;
    default:
      return false;
  }
}

export type ModelItem = Extract<RoomItem, { kind: "model" }>;

/**
 * What a model item is drawn as when its model did not load (docs/adr/0022): the procedural piece
 * of furniture with the same job, as wide as the model, standing in the same place; null for a small
 * thing that is simply left out.
 */
export function fallbackItem(item: ModelItem): RoomItem | null {
  const { width } = itemSize(item);
  const height = modelSize(item.id).height * (item.scale ?? 1);
  const { place } = item;
  switch (item.role) {
    case "desk":
      return { kind: "desk", place, width, things: item.things ?? [] };
    case "seat":
      return { kind: "chair", place, style: "armchair", cushion: MODEL_FALLBACK.seatCushion };
    case "shelf":
      return {
        kind: "bookcase",
        place,
        width,
        height,
        shelves: Math.max(2, Math.round(height * MODEL_FALLBACK.shelvesPerMetre)),
        seed: MODEL_FALLBACK.bookcaseSeed,
      };
    case "table":
      return { kind: "chest", place, y: item.y, width };
    case "lamp":
      return item.y < FLOOR_LEVEL ? { kind: "floorLantern", place } : null;
    case "none":
      return null;
  }
}

export interface Placement {
  x: number;
  z: number;
  yawDeg: number;
}

function isWallPlace(place: Place): place is WallPlace {
  return "wall" in place;
}

/** Where an item's centre stands (and how it is turned): against a wall or free on the floor. */
export function resolvePlacement(room: RoomSize, item: RoomItem): Placement {
  const { depth } = itemSize(item);
  const place: Place = item.place;
  if (!isWallPlace(place)) return { x: place.x, z: place.z, yawDeg: place.yawDeg };
  const at = item.kind === "photoString" ? (item.from + item.to) / HALF : place.at;
  // A model stands a little off the wall: the skirting and the panelling are proud of it.
  const gap = item.kind === "model" ? ROOM_MODEL_WALL_GAP : 0;
  const point = wallPoint(room, place.wall, wallU(room, place.wall, at), 0, depth / HALF + gap);
  return { x: point.x, z: point.z, yawDeg: wallYawDeg(place.wall) };
}

export interface Footprint extends Placement {
  width: number;
  depth: number;
}

export function footprintOf(room: RoomSize, item: RoomItem): Footprint {
  return { ...resolvePlacement(room, item), ...itemSize(item) };
}

/** The four corners of a footprint on the floor (x, z). */
export function footprintCorners(footprint: Footprint): [number, number][] {
  const yaw = degToRad(footprint.yawDeg);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const hw = footprint.width / HALF;
  const hd = footprint.depth / HALF;
  // A turn about y by `yaw` maps local (lx, lz) to (lx cos + lz sin, -lx sin + lz cos).
  return (
    [
      [-hw, -hd],
      [hw, -hd],
      [hw, hd],
      [-hw, hd],
    ] as const
  ).map(([lx, lz]): [number, number] => [
    footprint.x + lx * cos + lz * sin,
    footprint.z - lx * sin + lz * cos,
  ]);
}

function axesOf(footprint: Footprint): [number, number][] {
  const yaw = degToRad(footprint.yawDeg);
  return [
    [Math.cos(yaw), -Math.sin(yaw)],
    [Math.sin(yaw), Math.cos(yaw)],
  ];
}

function projectedRange(corners: readonly [number, number][], axis: readonly [number, number]) {
  const values = corners.map(([x, z]) => x * axis[0] + z * axis[1]);
  return { min: Math.min(...values), max: Math.max(...values) };
}

/** Do two oriented rectangles come closer than `gap` (separating axis test)? */
export function footprintsOverlap(a: Footprint, b: Footprint, gap = 0): boolean {
  const cornersA = footprintCorners(a);
  const cornersB = footprintCorners(b);
  for (const axis of [...axesOf(a), ...axesOf(b)]) {
    const rangeA = projectedRange(cornersA, axis);
    const rangeB = projectedRange(cornersB, axis);
    if (rangeA.max + gap <= rangeB.min || rangeB.max + gap <= rangeA.min) return false;
  }
  return true;
}

/* ------------------------------------------------------------------------------------------ *
 * Camera
 * ------------------------------------------------------------------------------------------ */

export interface ScreenPoint {
  /** 0 = left edge, 1 = right edge. */
  x: number;
  /** 0 = top edge, 1 = bottom edge. */
  y: number;
  /** Distance along the view direction. */
  depth: number;
}

function normalize(v: Vec3): Vec3 {
  const length = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / length, y: v.y / length, z: v.z / length };
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

/** Where a world point lands in the picture (null when it is behind the camera). */
export function projectToScreen(
  camera: RoomCamera,
  aspect: number,
  point: Vec3,
): ScreenPoint | null {
  const forward = normalize({
    x: camera.target.x - camera.position.x,
    y: camera.target.y - camera.position.y,
    z: camera.target.z - camera.position.z,
  });
  const right = normalize(cross(forward, UP));
  const up = cross(right, forward);
  const relative = {
    x: point.x - camera.position.x,
    y: point.y - camera.position.y,
    z: point.z - camera.position.z,
  };
  const depth = dot(relative, forward);
  if (depth <= EPSILON) return null;
  const halfHeight = Math.tan(degToRad(camera.fovDeg) / HALF) * depth;
  const ndcX = dot(relative, right) / (halfHeight * aspect);
  const ndcY = dot(relative, up) / halfHeight;
  return { x: (ndcX + 1) / HALF, y: (1 - ndcY) / HALF, depth };
}

/* ------------------------------------------------------------------------------------------ *
 * Sun
 * ------------------------------------------------------------------------------------------ */

/**
 * Unit vector from a window in `wall` towards the sun outside: `azimuthDeg` turns it along the wall
 * (positive = towards increasing `u`), `elevationDeg` lifts it above the horizon.
 */
export function sunToward(wall: Wall, azimuthDeg: number, elevationDeg: number): Vec3 {
  const frame = wallFrame({ width: 0, depth: 0, height: 0 }, wall);
  const azimuth = degToRad(azimuthDeg);
  const elevation = degToRad(elevationDeg);
  const outward = Math.cos(elevation) * Math.cos(azimuth);
  const lateral = Math.cos(elevation) * Math.sin(azimuth);
  return normalize({
    x: -frame.normal.x * outward + frame.uDir.x * lateral,
    y: Math.sin(elevation),
    z: -frame.normal.z * outward + frame.uDir.z * lateral,
  });
}

export interface RoomSun {
  /** Centre of the first window, on the inner wall plane. */
  target: Vec3;
  /** Unit vector from the window towards the sun. */
  toward: Vec3;
  wall: Wall;
}

/** The sun of a room: it shines through the first window. Null when the room has none. */
export function roomSun(preset: RoomPreset): RoomSun | null {
  const window = preset.items.find((item) => item.kind === "window");
  if (window?.kind !== "window") return null;
  const { wall, at } = window.place;
  const u = wallU(ROOM_SHELL, wall, at);
  return {
    target: wallPoint(ROOM_SHELL, wall, u, window.sill + window.height / HALF),
    toward: sunToward(wall, preset.lighting.sun.azimuthDeg, preset.lighting.sun.elevationDeg),
    wall,
  };
}

/* ------------------------------------------------------------------------------------------ *
 * Books, photos, strings
 * ------------------------------------------------------------------------------------------ */

export interface BookRules {
  minWidth: number;
  maxWidth: number;
  minHeight: number;
  maxHeight: number;
  gapChance: number;
  maxTiltDeg: number;
  tiltChance: number;
  colorCount: number;
}

export interface BookSpec {
  /** Left edge along the shelf. */
  x: number;
  width: number;
  height: number;
  /** Lean about the foot of the book (degrees; 0 = upright). */
  tiltDeg: number;
  colorIndex: number;
}

const BOOK_GAP_MIN = 0.1;
const BOOK_GAP_MAX = 0.22;

/** A row of books along a shelf of `length`, none taller than `limit`; leaning ones only after a gap. */
export function layoutBooks(
  random: Random,
  length: number,
  limit: number,
  rules: BookRules,
): BookSpec[] {
  // Every book advances x by at least its width, so a positive minimum width ends the loop.
  if (!(rules.minWidth > 0) || !Number.isFinite(length)) {
    throw new Error("layoutBooks needs a positive minimum book width and a finite shelf length");
  }
  const books: BookSpec[] = [];
  let x = 0;
  let afterGap = false;
  for (;;) {
    const width = between(random, rules.minWidth, rules.maxWidth);
    const height = Math.min(between(random, rules.minHeight, rules.maxHeight), limit);
    const lean = afterGap && random() < rules.tiltChance;
    const tiltDeg = lean ? between(random, rules.maxTiltDeg / HALF, rules.maxTiltDeg) : 0;
    const reach = width + Math.sin(degToRad(tiltDeg)) * height;
    if (x + reach > length) break;
    books.push({ x, width, height, tiltDeg, colorIndex: Math.floor(random() * rules.colorCount) });
    x += reach;
    afterGap = false;
    if (random() < rules.gapChance) {
      x += between(random, BOOK_GAP_MIN, BOOK_GAP_MAX);
      afterGap = true;
    }
  }
  return books;
}

export interface PhotoRules {
  minWidth: number;
  maxWidth: number;
  /** Width over height. */
  aspect: number;
  maxTiltDeg: number;
  margin: number;
}

export interface PhotoSpec {
  /** Centre inside the area (x from the left, y from the bottom). */
  x: number;
  y: number;
  width: number;
  height: number;
  tiltDeg: number;
  skyIndex: number;
  groundIndex: number;
}

/** Half extent of a tilted rectangle's bounding box. */
function tiltedHalfExtent(width: number, height: number, tiltDeg: number): Size2 {
  const tilt = Math.abs(degToRad(tiltDeg));
  return {
    width: (width * Math.cos(tilt) + height * Math.sin(tilt)) / HALF,
    depth: (width * Math.sin(tilt) + height * Math.cos(tilt)) / HALF,
  };
}

/**
 * Photos pinned in an `area` (metres) without overlapping: random tries, as many as fit (at most
 * `count`). Positions are the centres, measured from the area's lower left corner.
 */
export function layoutPhotos(
  random: Random,
  area: Size2,
  count: number,
  attempts: number,
  rules: PhotoRules,
  palette: { skies: number; grounds: number },
): PhotoSpec[] {
  const photos: PhotoSpec[] = [];
  const extents: Size2[] = [];
  for (let i = 0; i < count; i += 1) {
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const width = between(random, rules.minWidth, rules.maxWidth);
      const height = width / rules.aspect;
      const tiltDeg = between(random, -rules.maxTiltDeg, rules.maxTiltDeg);
      const half = tiltedHalfExtent(width, height, tiltDeg);
      const x = between(random, half.width + rules.margin, area.width - half.width - rules.margin);
      const y = between(random, half.depth + rules.margin, area.depth - half.depth - rules.margin);
      const clear = photos.every((other, index) => {
        const otherHalf = extents[index] ?? half;
        return (
          Math.abs(other.x - x) >= otherHalf.width + half.width + rules.margin ||
          Math.abs(other.y - y) >= otherHalf.depth + half.depth + rules.margin
        );
      });
      if (!clear) continue;
      photos.push({
        x,
        y,
        width,
        height,
        tiltDeg,
        skyIndex: Math.floor(random() * palette.skies),
        groundIndex: Math.floor(random() * palette.grounds),
      });
      extents.push(half);
      break;
    }
  }
  return photos;
}

/** Points of a cord hanging between two ends: a parabola that sags `sag` metres in the middle. */
export function sagCurve(from: Vec3, to: Vec3, sag: number, segments: number): Vec3[] {
  return Array.from({ length: segments + 1 }, (_, index) => {
    const t = index / segments;
    return {
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t - sag * PARABOLA * t * (1 - t),
      z: from.z + (to.z - from.z) * t,
    };
  });
}

/* ------------------------------------------------------------------------------------------ *
 * Checks
 * ------------------------------------------------------------------------------------------ */

/** The world points of an item that must stay out of the calm part of the picture. */
function calmPoints(room: RoomSize, item: RoomItem): Vec3[] {
  const placement = resolvePlacement(room, item);
  const height = "y" in item ? item.y : PROP_EYE_HEIGHT;
  if (item.kind === "photoString") {
    const { wall } = item.place;
    return [item.from, item.to].map((at) => wallPoint(room, wall, wallU(room, wall, at), item.y));
  }
  return [{ x: placement.x, y: height + FLAT_ITEM_HEIGHT, z: placement.z }];
}

/**
 * Rugs lie on the floor and fill the middle of the room, and the dim paintings and banners are
 * built to be low contrast: they may reach into the calm part.
 */
function isCalmExempt(item: RoomItem): boolean {
  return (
    item.kind === "rug" || item.kind === "frame" || (item.kind === "banner" && item.dim === true)
  );
}

/**
 * Everything wrong with a preset's layout, as readable lines (empty = fine): props outside the room,
 * standing props that overlap, tall furniture in front of a window, and props that land in the calm
 * left part of the picture (or behind the camera).
 */
export function checkRoomLayout(preset: RoomPreset, room: RoomSize = ROOM_SHELL): string[] {
  const problems: string[] = [];
  const standing = preset.items.filter(isStanding);
  const footprints = standing.map((item) => ({ item, footprint: footprintOf(room, item) }));

  for (const { item, footprint } of footprints) {
    const outside = footprintCorners(footprint).some(
      ([x, z]) =>
        Math.abs(x) > room.width / HALF + BOUNDS_TOLERANCE ||
        Math.abs(z) > room.depth / HALF + BOUNDS_TOLERANCE,
    );
    if (outside) problems.push(`${item.kind} leaves the room`);
  }
  footprints.forEach((a, index) => {
    for (const b of footprints.slice(index + 1)) {
      if (footprintsOverlap(a.footprint, b.footprint)) {
        problems.push(`${a.item.kind} overlaps ${b.item.kind}`);
      }
    }
  });

  const windows = preset.items.filter((item) => item.kind === "window");
  for (const window of windows) {
    if (window.kind !== "window") continue;
    const u = wallU(room, window.place.wall, window.place.at);
    for (const { item } of footprints) {
      const tall = item.kind === "bookcase" || (item.kind === "model" && item.role === "shelf");
      if (!tall || !isWallPlace(item.place)) continue;
      if (item.place.wall !== window.place.wall) continue;
      const itemU = wallU(room, item.place.wall, item.place.at);
      if (Math.abs(itemU - u) < (window.width + itemSize(item).width) / HALF) {
        problems.push("a bookcase stands in front of a window");
      }
    }
    if (window.sill < ROOM_SHELL.wainscot.height) {
      problems.push("a window sill is below the panelling");
    }
    if (window.sill + window.height > room.height - ROOM_SHELL.topRail.height) {
      problems.push("a window reaches into the top rail");
    }
  }

  for (const item of preset.items) {
    if (isCalmExempt(item)) continue;
    for (const point of calmPoints(room, item)) {
      const screen = projectToScreen(preset.camera, ROOM_RENDER.aspect, point);
      if (!screen) problems.push(`${item.kind} is behind the camera`);
      else if (screen.x < ROOM_RENDER.calmFraction) {
        problems.push(`${item.kind} reaches into the calm part (x ${screen.x.toFixed(2)})`);
      }
    }
  }
  return problems;
}

/** Every preset, checked (the unit tests assert that this is empty). */
export function checkAllRooms(): string[] {
  return Object.values(ROOM_PRESETS).flatMap((preset) =>
    checkRoomLayout(preset).map((line) => `${preset.id}: ${line}`),
  );
}
