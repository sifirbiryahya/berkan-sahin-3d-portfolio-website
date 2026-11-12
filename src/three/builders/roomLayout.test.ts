import { describe, expect, it } from "vitest";

import {
  ROOM_IDS,
  ROOM_PRESETS,
  ROOM_PROPS,
  ROOM_RENDER,
  ROOM_SHELL,
  type RoomItem,
  type RoomPreset,
} from "@/config/rooms";
import { mulberry32 } from "@/three/geometry/rng";

import {
  ceilingAo,
  checkAllRooms,
  checkRoomLayout,
  falloffMarks,
  floorAo,
  footprintCorners,
  frontWallFrame,
  frontWallU,
  footprintsOverlap,
  gridMarks,
  isStanding,
  itemSize,
  layoutBooks,
  layoutPhotos,
  postPositions,
  projectToScreen,
  resolvePlacement,
  roomSun,
  sagCurve,
  stopsBetween,
  subtractSpans,
  sunToward,
  wallAo,
  wallTone,
  wallFrame,
  wallPoint,
  wallRects,
  wallU,
  wallYawDeg,
  type Opening,
} from "./roomLayout";

const ROOM = { width: 9, depth: 8, height: 3.3 };
const ASPECT = ROOM_RENDER.aspect;

describe("walls", () => {
  it("the frames' normals point into the room and u runs along the wall", () => {
    for (const wall of ["back", "left", "right"] as const) {
      const frame = wallFrame(ROOM, wall);
      const inside = wallPoint(ROOM, wall, frame.length / 2, 1, 1);
      expect(Math.abs(inside.x)).toBeLessThan(ROOM.width / 2);
      expect(Math.abs(inside.z)).toBeLessThan(ROOM.depth / 2);
      const start = wallPoint(ROOM, wall, 0, 0);
      const end = wallPoint(ROOM, wall, frame.length, 0);
      expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeCloseTo(frame.length);
    }
  });

  it("wallU is the inverse of the along-wall coordinate of each wall", () => {
    expect(wallU(ROOM, "back", 0)).toBeCloseTo(ROOM.width / 2);
    expect(wallU(ROOM, "right", -ROOM.depth / 2)).toBeCloseTo(0);
    expect(wallU(ROOM, "left", ROOM.depth / 2)).toBeCloseTo(0);
    const point = wallPoint(ROOM, "left", wallU(ROOM, "left", 1.5), 0);
    expect(point.z).toBeCloseTo(1.5);
    expect(point.x).toBeCloseTo(-ROOM.width / 2);
  });

  it("an item against a wall faces into the room", () => {
    expect(wallYawDeg("back")).toBeCloseTo(0);
    expect(wallYawDeg("right")).toBeCloseTo(-90);
    expect(wallYawDeg("left")).toBeCloseTo(90);
  });

  it("wallRects covers the wall minus the openings exactly", () => {
    const openings: Opening[] = [
      { u: 3, width: 1.2, sill: 1.1, height: 1.2 },
      { u: 7, width: 2, sill: 1.2, height: 1.4 },
    ];
    const rects = wallRects(9, 3.3, openings);
    const area = rects.reduce((sum, r) => sum + (r.u1 - r.u0) * (r.v1 - r.v0), 0);
    const holes = openings.reduce((sum, o) => sum + o.width * o.height, 0);
    expect(area).toBeCloseTo(9 * 3.3 - holes);
    expect(wallRects(9, 3.3, [])).toEqual([{ u0: 0, u1: 9, v0: 0, v1: 3.3 }]);
  });

  it("wallRects handles an opening at the floor, at the top and at both ends", () => {
    const rects = wallRects(4, 3, [{ u: 2, width: 4, sill: 0, height: 3 }]);
    expect(rects).toEqual([]);
    const low = wallRects(4, 3, [{ u: 1, width: 2, sill: 0, height: 1 }]);
    expect(low.some((r) => r.v0 === 1 && r.v1 === 3)).toBe(true);
  });

  it("wallRects rejects overlapping openings and openings off the wall", () => {
    expect(() =>
      wallRects(9, 3, [
        { u: 3, width: 2, sill: 1, height: 1 },
        { u: 3.5, width: 2, sill: 1, height: 1 },
      ]),
    ).toThrow();
    expect(() => wallRects(4, 3, [{ u: 3.8, width: 1, sill: 1, height: 1 }])).toThrow();
    expect(() => wallRects(4, 3, [{ u: 2, width: 1, sill: 2.5, height: 1 }])).toThrow();
    expect(() => wallRects(4, 3, [{ u: 2, width: 1, sill: -0.1, height: 1 }])).toThrow();
  });

  it("stopsBetween keeps the ends, sorts and drops duplicates and outside marks", () => {
    expect(stopsBetween(0, 1, [0.5, 0.2, 0.2, -1, 2, 1])).toEqual([0, 0.2, 0.5, 1]);
    expect(stopsBetween(0, 1, [])).toEqual([0, 1]);
  });

  it("falloffMarks start at the crease and move in the given direction", () => {
    expect(falloffMarks(0, 2, [0.5], 1)).toEqual([0, 1, 2]);
    expect(falloffMarks(3, 2, [0.5], -1)).toEqual([3, 2, 1]);
  });

  it("posts always stand in both corners and keep clear of openings", () => {
    const openings: Opening[] = [{ u: 4.5, width: 1.9, sill: 1.2, height: 1.5 }];
    const posts = postPositions(9, 2.3, 0.35, 0.22, openings);
    expect(posts[0]).toBe(0);
    expect(posts[posts.length - 1]).toBeCloseTo(9);
    for (const u of posts.slice(1, -1)) {
      expect(Math.abs(u - 4.5)).toBeGreaterThanOrEqual(0.95 + 0.35 + 0.11);
    }
    expect(postPositions(9, 2.3, 0.35, 0.22, []).length).toBeGreaterThan(posts.length);
    expect(postPositions(1, 5, 0.1, 0.1, [])).toEqual([0, 1]);
  });

  it("posts keep off a bare stretch of plaster, but the corners keep theirs", () => {
    const clear = [{ u0: 0.1, u1: 4.3 }];
    const posts = postPositions(9, 2.3, 0.35, 0.22, [], clear);
    expect(posts[0]).toBe(0);
    for (const u of posts.slice(1)) {
      expect(u - 0.11 >= 4.3 || u + 0.11 <= 0.1).toBe(true);
    }
    expect(posts.length).toBeLessThan(postPositions(9, 2.3, 0.35, 0.22, []).length);
  });

  it("subtractSpans leaves what lies outside the spans, in order", () => {
    expect(subtractSpans(0, 9, [])).toEqual([{ u0: 0, u1: 9 }]);
    expect(subtractSpans(0, 9, [{ u0: 2, u1: 4 }])).toEqual([
      { u0: 0, u1: 2 },
      { u0: 4, u1: 9 },
    ]);
    expect(
      subtractSpans(0, 9, [
        { u0: 6, u1: 7 },
        { u0: -1, u1: 1 },
      ]),
    ).toEqual([
      { u0: 1, u1: 6 },
      { u0: 7, u1: 9 },
    ]);
    expect(subtractSpans(2, 3, [{ u0: 0, u1: 9 }])).toEqual([]);
    expect(subtractSpans(2, 3, [{ u0: 5, u1: 6 }])).toEqual([{ u0: 2, u1: 3 }]);
  });

  it("the front wall faces into the room and runs from its right corner to its left", () => {
    const frame = frontWallFrame(ROOM);
    expect(frame.normal).toEqual({ x: 0, y: 0, z: -1 });
    expect(frame.origin).toMatchObject({ x: ROOM.width / 2, z: ROOM.depth / 2 });
    expect(frame.length).toBe(ROOM.width);
    expect(frontWallU(ROOM, ROOM.width / 2)).toBe(0);
    expect(frontWallU(ROOM, 0)).toBe(ROOM.width / 2);
    // Like the preset walls, u × v = normal (the boxes laid against it face into the room).
    for (const wall of [frame, wallFrame(ROOM, "back")]) {
      expect(wall.uDir.x * wall.vDir.y - wall.uDir.y * wall.vDir.x).toBe(wall.normal.z);
    }
  });
});

describe("baked occlusion", () => {
  it("is darkest in the corners and fully open in the middle", () => {
    expect(floorAo(0, 0, ROOM)).toBeCloseTo(1);
    expect(floorAo(-ROOM.width / 2, 0, ROOM)).toBeLessThan(floorAo(-2, 0, ROOM));
    expect(floorAo(-ROOM.width / 2, -ROOM.depth / 2, ROOM)).toBeLessThan(
      floorAo(-ROOM.width / 2, 0, ROOM),
    );
    expect(ceilingAo(0, 0, ROOM)).toBeCloseTo(1);
    expect(ceilingAo(-ROOM.width / 2, 0, ROOM)).toBeLessThan(1);
    expect(wallAo(4.5, 2.5, 9, 5)).toBeCloseTo(1);
    expect(wallAo(4.5, 0, 9, 5)).toBeLessThan(wallAo(4.5, 1, 9, 5));
    expect(wallAo(0, 2.5, 9, 5)).toBeLessThan(wallAo(4.5, 2.5, 9, 5));
    expect(wallAo(4.5, 5, 9, 5)).toBeLessThan(wallAo(4.5, 4.4, 9, 5));
  });
});

describe("footprints", () => {
  const box = { x: 0, z: 0, yawDeg: 0, width: 2, depth: 1 };

  it("an unturned box has corners at its half sizes", () => {
    const corners = footprintCorners(box);
    expect(corners).toHaveLength(4);
    expect(corners.map(([x]) => Math.abs(x))).toEqual([1, 1, 1, 1]);
  });

  it("a quarter turn swaps width and depth", () => {
    const turned = footprintCorners({ ...box, yawDeg: 90 });
    const xs = turned.map(([x]) => Math.abs(x));
    const zs = turned.map(([, z]) => Math.abs(z));
    expect(Math.max(...xs)).toBeCloseTo(0.5);
    expect(Math.max(...zs)).toBeCloseTo(1);
  });

  it("overlap is detected, also for turned boxes, and a gap can be demanded", () => {
    expect(footprintsOverlap(box, { ...box, x: 1.5 })).toBe(true);
    expect(footprintsOverlap(box, { ...box, x: 2.5 })).toBe(false);
    expect(footprintsOverlap(box, { ...box, x: 2.1 }, 0.2)).toBe(true);
    expect(footprintsOverlap(box, { x: 0, z: 1.2, yawDeg: 45, width: 1, depth: 1 })).toBe(true);
    expect(footprintsOverlap(box, { x: 0, z: 3, yawDeg: 45, width: 1, depth: 1 })).toBe(false);
  });
});

describe("items", () => {
  it("every item kind has a positive size", () => {
    const seen = new Set<string>();
    for (const id of ROOM_IDS) {
      for (const item of ROOM_PRESETS[id].items) {
        seen.add(item.kind);
        const size = itemSize(item);
        expect(size.width, item.kind).toBeGreaterThan(0);
        expect(size.depth, item.kind).toBeGreaterThan(0);
      }
    }
    expect(seen.size).toBeGreaterThan(10);
  });

  it("sizes every kind", () => {
    const place = { x: 0, z: 0, yawDeg: 0 };
    const wall = { wall: "back", at: 0 } as const;
    const items: RoomItem[] = [
      { kind: "chair", place, style: "armchair", cushion: "#fff" },
      { kind: "chair", place, style: "stool", cushion: "#fff" },
      { kind: "mailbox", place: wall, y: 1 },
      { kind: "wallLantern", place: wall, y: 1 },
      { kind: "banner", place: wall, y: 1, width: 1, height: 2 },
      { kind: "photoBoard", place: wall, y: 1, width: 2, height: 1, photos: 3, seed: 1 },
      { kind: "photoString", place: wall, from: 1, to: 1, y: 2, sag: 0.2, photos: 2, seed: 1 },
      { kind: "polaroid", place: wall, y: 1, width: 1 },
      { kind: "globe", place },
      { kind: "plant", place, y: 0, scale: 2, bloom: "#fff" },
    ];
    for (const item of items) {
      const size = itemSize(item);
      expect(size.width).toBeGreaterThan(0);
      expect(size.depth).toBeGreaterThan(0);
    }
    expect(itemSize(items[9] as RoomItem).width).toBeCloseTo(ROOM_PROPS.footprint.plant.width * 2);
  });

  it("only furniture and floor props stand; raised ones and wall hangings do not", () => {
    const place = { x: 0, z: 0, yawDeg: 0 };
    expect(isStanding({ kind: "chest", place, y: 0, width: 1 })).toBe(true);
    expect(isStanding({ kind: "chest", place, y: 0.5, width: 1 })).toBe(false);
    expect(isStanding({ kind: "plant", place, y: 0.9, scale: 1, bloom: "#fff" })).toBe(false);
    expect(isStanding({ kind: "rug", place, width: 2, depth: 2 })).toBe(false);
    expect(isStanding({ kind: "barrel", place, scale: 1 })).toBe(true);
    expect(isStanding({ kind: "projector", place, height: 0.6 })).toBe(true);
    expect(isStanding({ kind: "projector", place, height: 2.5, mount: "ceiling" })).toBe(false);
  });

  it("an item against a wall stands flush with it, facing into the room", () => {
    const desk: RoomItem = { kind: "desk", place: { wall: "back", at: 2 }, width: 2, things: [] };
    const placement = resolvePlacement(ROOM, desk);
    expect(placement.x).toBeCloseTo(2);
    expect(placement.z).toBeCloseTo(-ROOM.depth / 2 + ROOM_PROPS.desk.depth / 2);
    expect(placement.yawDeg).toBeCloseTo(0);

    const side: RoomItem = {
      kind: "bookcase",
      place: { wall: "right", at: -1 },
      width: 2,
      height: 2,
      shelves: 3,
      seed: 1,
    };
    const sidePlacement = resolvePlacement(ROOM, side);
    expect(sidePlacement.x).toBeCloseTo(ROOM.width / 2 - ROOM_PROPS.bookcase.depth / 2);
    expect(sidePlacement.z).toBeCloseTo(-1);
    expect(sidePlacement.yawDeg).toBeCloseTo(-90);

    const free = resolvePlacement(ROOM, {
      kind: "globe",
      place: { x: 1, z: 2, yawDeg: 30 },
    });
    expect(free).toEqual({ x: 1, z: 2, yawDeg: 30 });
  });

  it("a string of photos is placed at the middle of its ends", () => {
    const placement = resolvePlacement(ROOM, {
      kind: "photoString",
      place: { wall: "back", at: 0 },
      from: 1,
      to: 3,
      y: 2,
      sag: 0.2,
      photos: 3,
      seed: 1,
    });
    expect(placement.x).toBeCloseTo(2);
  });
});

describe("camera", () => {
  const camera = {
    position: { x: 0, y: 0, z: 5 },
    target: { x: 0, y: 0, z: 0 },
    fovDeg: 90,
  };

  it("the point the camera looks at is the middle of the picture", () => {
    const screen = projectToScreen(camera, ASPECT, { x: 0, y: 0, z: 0 });
    expect(screen?.x).toBeCloseTo(0.5);
    expect(screen?.y).toBeCloseTo(0.5);
    expect(screen?.depth).toBeCloseTo(5);
  });

  it("right is right and up is up; points behind the camera are null", () => {
    const right = projectToScreen(camera, ASPECT, { x: 1, y: 0, z: 0 });
    const up = projectToScreen(camera, ASPECT, { x: 0, y: 1, z: 0 });
    expect(right?.x).toBeGreaterThan(0.5);
    expect(up?.y).toBeLessThan(0.5);
    expect(projectToScreen(camera, ASPECT, { x: 0, y: 0, z: 9 })).toBeNull();
  });

  it("the vertical field of view maps the frame edges", () => {
    // fov 90 at distance 5: half height 5, so y = 5 is the top edge.
    expect(projectToScreen(camera, ASPECT, { x: 0, y: 5, z: 0 })?.y).toBeCloseTo(0);
    expect(projectToScreen(camera, ASPECT, { x: 5 * ASPECT, y: 0, z: 0 })?.x).toBeCloseTo(1);
  });
});

describe("sun", () => {
  it("shines in from outside: away from the wall's inside, lifted by the elevation", () => {
    const toward = sunToward("back", 0, 30);
    expect(toward.z).toBeLessThan(0);
    expect(toward.y).toBeCloseTo(0.5);
    expect(Math.hypot(toward.x, toward.y, toward.z)).toBeCloseTo(1);
    expect(sunToward("right", 0, 0).x).toBeCloseTo(1);
    expect(sunToward("left", 0, 0).x).toBeCloseTo(-1);
  });

  it("a positive azimuth turns it along the wall", () => {
    expect(sunToward("back", 40, 0).x).toBeGreaterThan(0);
    expect(sunToward("right", 40, 0).z).toBeGreaterThan(0);
  });

  it("belongs to the first window; a room without one has none", () => {
    for (const id of ROOM_IDS) {
      const sun = roomSun(ROOM_PRESETS[id]);
      expect(sun, id).not.toBeNull();
      expect(sun?.target.y).toBeGreaterThan(ROOM_SHELL.wainscot.height);
    }
    const bare: RoomPreset = { ...ROOM_PRESETS.about, items: [] };
    expect(roomSun(bare)).toBeNull();
  });
});

describe("books", () => {
  const rules = {
    ...ROOM_PROPS.bookcase.books,
    colorCount: ROOM_PROPS.bookcase.books.colors.length,
  };

  it("fills a shelf without overlap or overflow, deterministically", () => {
    const books = layoutBooks(mulberry32(3), 2.2, 0.3, rules);
    expect(books.length).toBeGreaterThan(10);
    let edge = 0;
    for (const book of books) {
      expect(book.x).toBeGreaterThanOrEqual(edge - 1e-9);
      expect(book.height).toBeLessThanOrEqual(0.3);
      edge = book.x + book.width;
      expect(edge).toBeLessThanOrEqual(2.2 + 1e-9);
      expect(book.colorIndex).toBeLessThan(rules.colorCount);
    }
    expect(layoutBooks(mulberry32(3), 2.2, 0.3, rules)).toEqual(books);
    expect(layoutBooks(mulberry32(4), 2.2, 0.3, rules)).not.toEqual(books);
  });

  it("leans books only after a gap and puts nothing on a shelf that is too short", () => {
    const gappy = { ...rules, gapChance: 1, tiltChance: 1 };
    const books = layoutBooks(mulberry32(1), 3, 0.3, gappy);
    expect(books[0]?.tiltDeg).toBe(0);
    expect(books.slice(1).every((book) => book.tiltDeg > 0)).toBe(true);
    expect(layoutBooks(mulberry32(1), 0.01, 0.3, rules)).toEqual([]);
  });

  it("refuses rules that could never end the row, and the real rules are valid", () => {
    expect(ROOM_PROPS.bookcase.books.minWidth).toBeGreaterThan(0);
    expect(ROOM_PROPS.bookcase.books.maxWidth).toBeGreaterThanOrEqual(
      ROOM_PROPS.bookcase.books.minWidth,
    );
    expect(() => layoutBooks(mulberry32(1), 2, 0.3, { ...rules, minWidth: 0 })).toThrow();
    expect(() => layoutBooks(mulberry32(1), 2, 0.3, { ...rules, minWidth: Number.NaN })).toThrow();
    expect(() => layoutBooks(mulberry32(1), Infinity, 0.3, rules)).toThrow();
  });
});

describe("photos", () => {
  const rules = ROOM_PROPS.photoBoard.photo;
  const palette = { skies: 5, grounds: 5 };

  it("places photos inside the area without overlap", () => {
    const area = { width: 3.3, depth: 1.7 };
    const photos = layoutPhotos(mulberry32(31), area, 14, 40, rules, palette);
    expect(photos.length).toBeGreaterThan(8);
    for (const photo of photos) {
      expect(photo.x - photo.width / 2).toBeGreaterThanOrEqual(0);
      expect(photo.x + photo.width / 2).toBeLessThanOrEqual(area.width);
      expect(photo.y - photo.height / 2).toBeGreaterThanOrEqual(0);
      expect(photo.y + photo.height / 2).toBeLessThanOrEqual(area.depth);
    }
    photos.forEach((a, index) => {
      for (const b of photos.slice(index + 1)) {
        const apart =
          Math.abs(a.x - b.x) >= ((a.width + b.width) / 2) * 0.8 ||
          Math.abs(a.y - b.y) >= ((a.height + b.height) / 2) * 0.8;
        expect(apart).toBe(true);
      }
    });
    expect(layoutPhotos(mulberry32(31), area, 14, 40, rules, palette)).toEqual(photos);
  });

  it("stops trying when nothing more fits", () => {
    const tiny = { width: 0.5, depth: 0.5 };
    const photos = layoutPhotos(mulberry32(1), tiny, 50, 10, rules, palette);
    expect(photos.length).toBeLessThan(50);
  });
});

describe("strings", () => {
  it("a cord sags in the middle and keeps its ends", () => {
    const from = { x: 0, y: 2, z: 0 };
    const to = { x: 4, y: 2.4, z: 0 };
    const points = sagCurve(from, to, 0.3, 8);
    expect(points).toHaveLength(9);
    expect(points[0]).toEqual(from);
    expect(points[8]?.y).toBeCloseTo(2.4);
    const middle = points[4];
    expect(middle?.y).toBeCloseTo(2.2 - 0.3);
    expect(middle?.x).toBeCloseTo(2);
  });
});

describe("preset layouts", () => {
  it("all four rooms are valid: inside the room, no collisions, calm left side", () => {
    expect(checkAllRooms()).toEqual([]);
  });

  it("the checks do catch mistakes", () => {
    const base = ROOM_PRESETS.about;
    const withItem = (item: RoomItem): RoomPreset => ({ ...base, items: [...base.items, item] });
    const bad = (item: RoomItem) => checkRoomLayout(withItem(item));

    expect(bad({ kind: "barrel", place: { x: 50, z: 0, yawDeg: 0 }, scale: 1 })).toContain(
      "barrel leaves the room",
    );
    expect(
      bad({ kind: "chest", place: { x: 3.4, z: -1.2, yawDeg: -90 }, y: 0, width: 1 }).join(),
    ).toContain("overlaps");
    expect(bad({ kind: "barrel", place: { x: -3, z: 1, yawDeg: 0 }, scale: 1 }).join()).toContain(
      "calm part",
    );
    expect(
      bad({
        kind: "bookcase",
        place: { wall: "back", at: 2.5 },
        width: 2,
        height: 2,
        shelves: 3,
        seed: 1,
      }),
    ).toContain("a bookcase stands in front of a window");
    expect(
      bad({
        kind: "window",
        place: { wall: "right", at: 2 },
        width: 1,
        height: 1,
        sill: 0.5,
        curtains: false,
        plants: [],
      }),
    ).toContain("a window sill is below the panelling");
    expect(
      bad({
        kind: "window",
        place: { wall: "right", at: 2 },
        width: 1,
        height: 2.5,
        sill: 1.2,
        curtains: false,
        plants: [],
      }),
    ).toContain("a window reaches into the top rail");

    const behind: RoomPreset = {
      ...base,
      camera: {
        ...base.camera,
        position: { x: 0, y: 1.5, z: -9 },
        target: { x: 0, y: 1.5, z: -10 },
      },
    };
    expect(checkRoomLayout(behind).some((line) => line.includes("behind the camera"))).toBe(true);
  });

  it("every room has windows or lamps for its light, and anchors a text-free left side", () => {
    for (const id of ROOM_IDS) {
      const preset = ROOM_PRESETS[id];
      expect(preset.items.some((item) => item.kind === "window")).toBe(true);
      expect(
        preset.items.some(
          (item) =>
            item.kind === "wallLantern" ||
            item.kind === "floorLantern" ||
            (item.kind === "desk" && item.things.some((thing) => thing.thing === "lantern")),
        ),
      ).toBe(true);
    }
  });
});

describe("plaster tone and grid marks", () => {
  it("gridMarks gives a mark every step inside the span, none at the ends", () => {
    expect(gridMarks(2, 0.5)).toEqual([0.5, 1, 1.5]);
    expect(gridMarks(0.4, 0.5)).toEqual([]);
  });

  it("the tone wanders around 1 within its amplitude and differs between walls", () => {
    const { amplitude } = ROOM_SHELL.tone;
    const values: number[] = [];
    for (let u = 0; u < 9; u += 0.37) {
      for (let v = 0; v < 3; v += 0.41) {
        const tone = wallTone(u, v, 1);
        expect(Math.abs(tone - 1)).toBeLessThanOrEqual(amplitude + 1e-9);
        values.push(tone);
      }
    }
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(amplitude / 4);
    expect(wallTone(3.3, 1.2, 1)).not.toBe(wallTone(3.3, 1.2, 3));
    expect(wallTone(3.3, 1.2, 1)).toBe(wallTone(3.3, 1.2, 1));
  });

  it("the far end of the room is darker: the left wall and the left of the back wall", () => {
    const { dark } = ROOM_SHELL.calm;
    expect(wallTone(4, 1.5, 0)).toBeLessThan(wallTone(8, 1.5, 0));
    expect(wallTone(1, 1.5, 2)).toBeLessThan(wallTone(1, 1.5, 1) * (dark + 0.2));
    expect(wallTone(0.5, 1.5, 0)).toBeLessThan(wallTone(0.5, 1.5, 1) * (dark + 0.2));
  });
});

describe("dim wall art in the calm part", () => {
  it("frames and dim banners may stand there, bright banners may not", () => {
    const base = ROOM_PRESETS.about;
    const test = (item: RoomItem) => checkRoomLayout({ ...base, items: [...base.items, item] });
    const wall = { wall: "back", at: -3.5 } as const;
    expect(
      test({ kind: "frame", place: wall, y: 1.9, width: 1, height: 0.8, painting: 0 }),
    ).toEqual([]);
    expect(
      test({ kind: "banner", place: wall, y: 1.8, width: 0.5, height: 1.5, dim: true }),
    ).toEqual([]);
    expect(test({ kind: "banner", place: wall, y: 1.8, width: 0.5, height: 1.5 }).join()).toContain(
      "calm part",
    );
    expect(
      itemSize({ kind: "frame", place: wall, y: 1, width: 1, height: 1, painting: 0 }),
    ).toEqual({
      width: 1,
      depth: ROOM_PROPS.frame.depth,
    });
  });
});
