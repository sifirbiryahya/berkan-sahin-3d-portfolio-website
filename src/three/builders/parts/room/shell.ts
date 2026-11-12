import type { Vector3 } from "three";

import { ROOM_SHELL, type Wall } from "@/config/rooms";
import type { Vec3 } from "@/lib/geometry";

import type { BoxFace } from "@/three/geometry/shapes";

import {
  ceilingAo,
  falloffMarks,
  frontWallFrame,
  gridMarks,
  floorAo,
  postPositions,
  stopsBetween,
  subtractSpans,
  wallAo,
  wallTone,
  wallFrame,
  wallRects,
  type Opening,
  type RoomSize,
  type WallFrame,
  type WallSpan,
} from "../../roomLayout";

import type { RoomKit } from "./kit";

const HALF = 2;
const WALLS: readonly Wall[] = ["back", "right", "left"];
/** The front wall's own pattern of plaster tone (after the three preset walls). */
const FRONT_WALL_INDEX = WALLS.length;
const Z_AXIS: Vec3 = { x: 0, y: 0, z: 1 };
const X_AXIS: Vec3 = { x: 1, y: 0, z: 0 };

const { ao, colors } = ROOM_SHELL;

/** Marks for a span of `length` that darkens at both ends: vertices where the falloffs need them. */
function endMarks(length: number, radius: number): number[] {
  return [...falloffMarks(0, radius, ao.steps, 1), ...falloffMarks(length, radius, ao.steps, -1)];
}

interface WallBox {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  /** Thickness: positive towards the room (a panel), negative into the wall (its body). */
  out: number;
  color: string;
}

/** A box lying against a wall, turned so its local z points into the room. */
function wallBox(
  kit: RoomKit,
  frame: WallFrame,
  batch: "plaster" | "timber" | "flat",
  box: WallBox,
  omit: readonly BoxFace[],
): void {
  const centerU = (box.u0 + box.u1) / HALF;
  const centerV = (box.v0 + box.v1) / HALF;
  const thickness = Math.abs(box.out);
  const centre = {
    x: frame.origin.x + frame.uDir.x * centerU + (frame.normal.x * box.out) / HALF,
    y: centerV,
    z: frame.origin.z + frame.uDir.z * centerU + (frame.normal.z * box.out) / HALF,
  };
  kit.box(batch, {
    size: { x: box.u1 - box.u0, y: box.v1 - box.v0, z: thickness },
    at: centre,
    rotation: { x: 0, y: Math.atan2(-frame.uDir.z, frame.uDir.x), z: 0 },
    omit,
    color: box.color,
  });
}

/** The wall's own coordinates of a room-space point. */
function wallCoords(frame: WallFrame, position: Vector3): { u: number; v: number } {
  return {
    u: (position.x - frame.origin.x) * frame.uDir.x + (position.z - frame.origin.z) * frame.uDir.z,
    v: position.y,
  };
}

/**
 * One wall: plaster around its openings with the wall's body behind, panelling, skirting, the top
 * rail and the posts. On the `plain` spans the plaster is left bare (no panelling, no post).
 */
function buildWall(
  kit: RoomKit,
  room: RoomSize,
  frame: WallFrame,
  wallIndex: number,
  openings: readonly Opening[],
  plain: readonly WallSpan[],
): void {
  const { wainscot, skirting, post, topRail, wallThickness } = ROOM_SHELL;
  const occlusion = (position: Vector3) => {
    const { u, v } = wallCoords(frame, position);
    return wallAo(u, v, frame.length, room.height);
  };
  // The plaster also wanders in value, so a wall is not one flat colour.
  const plasterShade = (position: Vector3) => {
    const { u, v } = wallCoords(frame, position);
    return wallAo(u, v, frame.length, room.height) * wallTone(u, v, wallIndex);
  };
  const toneMarksU = gridMarks(frame.length, ROOM_SHELL.tone.step);
  const toneMarksV = gridMarks(room.height, ROOM_SHELL.tone.step);

  for (const rect of wallRects(frame.length, room.height, openings)) {
    const uStops = stopsBetween(rect.u0, rect.u1, [
      ...endMarks(frame.length, ao.wallCorner.radius),
      ...toneMarksU,
    ]);
    const vStops = stopsBetween(rect.v0, rect.v1, [
      ...toneMarksV,
      ...falloffMarks(0, ao.wallFoot.radius, ao.steps, 1),
      ...falloffMarks(room.height, ao.wallCeiling.radius, ao.steps, -1),
    ]);
    kit.grid(
      "plaster",
      { origin: frame.origin, uDir: frame.uDir, vDir: frame.vDir, uStops, vStops },
      colors.plaster,
      plasterShade,
    );
    // The body of the wall behind: its sides show in the reveal of a window.
    wallBox(kit, frame, "plaster", { ...rect, out: -wallThickness, color: colors.plaster }, [
      "pz",
      "nz",
    ]);

    if (rect.v0 === 0) {
      // Panelling up to the cap rail (the rect is at least that tall: checked by the layout test).
      const panelTop = Math.min(rect.v1, wainscot.height);
      for (const run of subtractSpans(rect.u0, rect.u1, plain)) {
        const panelOrigin = {
          x: frame.origin.x + frame.normal.x * wainscot.proud,
          y: 0,
          z: frame.origin.z + frame.normal.z * wainscot.proud,
        };
        kit.grid(
          "timber",
          {
            origin: panelOrigin,
            uDir: frame.uDir,
            vDir: frame.vDir,
            uStops: stopsBetween(run.u0, run.u1, endMarks(frame.length, ao.wallCorner.radius)),
            vStops: stopsBetween(0, panelTop, falloffMarks(0, ao.wallFoot.radius, ao.steps, 1)),
          },
          colors.wainscot,
          occlusion,
        );
        wallBox(
          kit,
          frame,
          "timber",
          {
            u0: run.u0,
            u1: run.u1,
            v0: panelTop - wainscot.capHeight,
            v1: panelTop,
            out: wainscot.capProud,
            color: colors.wainscotCap,
          },
          ["nz"],
        );
      }
      // The skirting runs on under a bare stretch too.
      wallBox(
        kit,
        frame,
        "timber",
        {
          u0: rect.u0,
          u1: rect.u1,
          v0: 0,
          v1: skirting.height,
          out: skirting.proud,
          color: colors.skirting,
        },
        ["nz", "ny"],
      );
    }
  }

  wallBox(
    kit,
    frame,
    "timber",
    {
      u0: 0,
      u1: frame.length,
      v0: room.height - topRail.height,
      v1: room.height,
      out: topRail.proud,
      color: colors.topRail,
    },
    ["nz"],
  );

  for (const u of postPositions(
    frame.length,
    post.spacing,
    post.margin,
    post.size,
    openings,
    plain,
  )) {
    const half = post.size / HALF;
    const from = Math.max(0, u - half);
    const to = Math.min(frame.length, u + half);
    wallBox(
      kit,
      frame,
      "timber",
      { u0: from, u1: to, v0: 0, v1: room.height, out: post.proud, color: colors.post },
      ["nz"],
    );
  }
}

/**
 * The closed door of a front wall: an opening on the floor, `u` its centre along the wall (from
 * the wall's right corner, `frontWallU`).
 */
export interface FrontDoor {
  u: number;
  width: number;
  height: number;
}

export interface ShellOptions {
  /** False leaves the ceiling and its beams out. */
  ceiling?: boolean;
  /**
   * A fourth wall where the offline pictures look in, with a closed door: the room the visitor
   * walks in at eye level is closed all round (docs/adr/0014). Null or absent: no front wall.
   */
  front?: { door: FrontDoor } | null;
  /** Stretches of a wall left as bare plaster (no panelling, no posts), e.g. under a projection. */
  plainSpans?: Partial<Record<Wall, readonly WallSpan[]>>;
}

/** The frame, the planks and the handle of the closed door in a front wall. */
function buildDoor(kit: RoomKit, frame: WallFrame, door: FrontDoor): void {
  const d = ROOM_SHELL.frontDoor;
  const u0 = door.u - door.width / HALF;
  const u1 = door.u + door.width / HALF;
  // The leaf fills the opening, flush with the room side of the wall: planks of two shades.
  const plankWidth = door.width / d.planks;
  for (let i = 0; i < d.planks; i += 1) {
    wallBox(
      kit,
      frame,
      "timber",
      {
        u0: u0 + i * plankWidth,
        u1: u0 + (i + 1) * plankWidth,
        v0: 0,
        v1: door.height,
        out: -d.leafDepth,
        color: i % HALF === 0 ? d.colors.leaf : d.colors.leafAlt,
      },
      ["nz", "ny"],
    );
  }
  // The frame: two jambs and a head, standing proud of the wall.
  // The jambs reach a little into the opening, so their faces never lie in the plane of the
  // skirting's and the wainscot cap's ends.
  const lap = d.trimLap;
  const top = door.height + d.trimWidth;
  const trims: { u0: number; u1: number; v0: number; v1: number }[] = [
    { u0: u0 - d.trimWidth, u1: u0 + lap, v0: 0, v1: top },
    { u0: u1 - lap, u1: u1 + d.trimWidth, v0: 0, v1: top },
    { u0, u1, v0: door.height - lap, v1: top },
  ];
  for (const trim of trims) {
    wallBox(kit, frame, "timber", { ...trim, out: d.trimProud, color: d.colors.trim }, ["nz"]);
  }
  const handleU = u1 - d.handle.inset;
  wallBox(
    kit,
    frame,
    "flat",
    {
      u0: handleU - d.handle.width / HALF,
      u1: handleU + d.handle.width / HALF,
      v0: d.handle.y - d.handle.height / HALF,
      v1: d.handle.y + d.handle.height / HALF,
      out: d.handle.proud,
      color: d.colors.handle,
    },
    ["nz"],
  );
}

/** Floor, ceiling with beams, and the walls with panelling, posts and rails. */
export function buildShell(
  kit: RoomKit,
  room: RoomSize,
  openings: Record<Wall, readonly Opening[]>,
  options: ShellOptions = {},
): void {
  const withCeiling = options.ceiling ?? true;
  const halfW = room.width / HALF;
  const halfD = room.depth / HALF;

  kit.grid(
    "planks",
    {
      origin: { x: -halfW, y: 0, z: -halfD },
      uDir: Z_AXIS,
      vDir: X_AXIS,
      uStops: stopsBetween(0, room.depth, endMarks(room.depth, ao.floor.radius)),
      vStops: stopsBetween(0, room.width, endMarks(room.width, ao.floor.radius)),
    },
    colors.floor,
    (position) => floorAo(position.x, position.z, room),
  );

  if (withCeiling) {
    kit.grid(
      "planks",
      {
        origin: { x: -halfW, y: room.height, z: -halfD },
        uDir: X_AXIS,
        vDir: Z_AXIS,
        uStops: stopsBetween(0, room.width, endMarks(room.width, ao.ceiling.radius)),
        vStops: stopsBetween(0, room.depth, endMarks(room.depth, ao.ceiling.radius)),
      },
      colors.ceiling,
      (position) => ceilingAo(position.x, position.z, room),
    );

    const { beamSpacing, beamWidth, beamHeight } = ROOM_SHELL.ceiling;
    const beams = Math.max(1, Math.round(room.depth / beamSpacing));
    for (let i = 0; i <= beams; i += 1) {
      kit.box("timber", {
        size: { x: room.width, y: beamHeight, z: beamWidth },
        at: { x: 0, y: room.height - beamHeight / HALF, z: -halfD + (i * room.depth) / beams },
        color: colors.beam,
        omit: ["py"],
      });
    }
  }

  WALLS.forEach((wall, index) => {
    buildWall(
      kit,
      room,
      wallFrame(room, wall),
      index,
      openings[wall],
      options.plainSpans?.[wall] ?? [],
    );
  });
  const front = options.front ?? null;
  if (front !== null) {
    const frame = frontWallFrame(room);
    const { door } = front;
    buildWall(
      kit,
      room,
      frame,
      FRONT_WALL_INDEX,
      [{ u: door.u, width: door.width, sill: 0, height: door.height }],
      [],
    );
    buildDoor(kit, frame, door);
  }
}
