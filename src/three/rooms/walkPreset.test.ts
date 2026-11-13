import { describe, expect, it } from "vitest";

import { INTERIOR_ROOMS, type WalkableRoom } from "@/config/interiorRooms";
import { ROOM_FEED, ROOM_SCREEN } from "@/config/roomScreen";
import { ROOM_PRESETS, ROOM_SHELL } from "@/config/rooms";

import { radToDeg } from "@/lib/geometry";

import { frontWallU, wallPoint, wallU } from "../builders/roomLayout";
import { walkPreset, walkShell } from "./walkPreset";

const room = INTERIOR_ROOMS.cv as WalkableRoom;
const ROOMS = Object.values(INTERIOR_ROOMS);

describe("walkShell", () => {
  it("closes the room: a ceiling and a front wall with the room's door", () => {
    const shell = walkShell(room);
    expect(shell.ceiling).toBe(true);
    expect(shell.front?.door).toEqual({
      u: frontWallU(ROOM_SHELL, room.door.x),
      width: room.door.width,
      height: room.door.height,
    });
  });

  it("leaves the plaster bare under the projection, a little wider than the picture", () => {
    const { screen } = room;
    if (screen === null) throw new Error("the CV room has a projection");
    const spans = walkShell(room).plainSpans?.[screen.wall] ?? [];
    const centre = wallU(ROOM_SHELL, screen.wall, screen.at);
    expect(spans).toHaveLength(1);
    expect(spans[0]?.u0).toBeCloseTo(centre - screen.width / 2 - ROOM_SCREEN.plainMarginM);
    expect(spans[0]?.u1).toBeCloseTo(centre + screen.width / 2 + ROOM_SCREEN.plainMarginM);
  });

  it("leaves no bare plaster in a room without a projection", () => {
    expect(walkShell({ ...room, screen: null }).plainSpans).toEqual({});
  });
});

describe("every room's spawn", () => {
  it.each(ROOMS)("$id: faces the middle of the projection, so it is in view on arrival", (room) => {
    const { screen, spawn } = room;
    if (screen === null) throw new Error("every room has a projection");
    const centre = wallPoint(ROOM_SHELL, screen.wall, wallU(ROOM_SHELL, screen.wall, screen.at), 0);
    const towards = radToDeg(Math.atan2(centre.x - spawn.x, centre.z - spawn.z));
    expect(Math.abs(towards - spawn.yawDeg)).toBeLessThan(1);
  });
});

describe("walkPreset", () => {
  it.each(ROOMS)(
    "$id: hangs a projector from the ceiling in line with a projected picture, none for a display",
    (room) => {
      const projector = walkPreset(room).items.find((item) => item.kind === "projector");
      if (room.screen?.look === "display") {
        expect(projector).toBeUndefined();
        return;
      }
      expect(projector).toMatchObject({ mount: "ceiling" });
      if (projector?.kind !== "projector" || room.screen === null) return;
      expect(projector.place.x).toBe(room.screen.at);
    },
  );

  it("posts: shows the feed on a display in the picture's own shape", () => {
    const screen = ROOMS.find((room) => room.id === "posts")?.screen;
    expect(screen?.look).toBe("display");
    expect((screen?.width ?? 0) / (screen?.height ?? 1)).toBeCloseTo(ROOM_FEED.aspect, 1);
  });

  it.each(ROOMS)("$id: every item it leaves out is one of the preset's", (room) => {
    const preset = ROOM_PRESETS[room.presetId];
    expect(walkPreset(room).items.length).toBe(
      preset.items.length - room.removeItems.length + room.extraItems.length,
    );
  });

  it.each(ROOMS)("$id: nothing else hangs on the bare plaster under the picture", (room) => {
    const { screen } = room;
    if (screen === null) return;
    const centre = screen.at;
    const half = screen.width / 2 + ROOM_SCREEN.plainMarginM;
    for (const item of walkPreset(room).items) {
      if (!("wall" in item.place) || item.place.wall !== screen.wall) continue;
      if (item.kind === "projector") continue;
      const reach = "width" in item ? item.width / 2 : 0;
      const clear =
        item.place.at + reach <= centre - half || item.place.at - reach >= centre + half;
      expect(clear, `${item.kind} at ${item.place.at}`).toBe(true);
    }
  });
});

describe("every room's projection", () => {
  it.each(ROOMS)(
    "$id: has its picture's shape and falls between the skirting and the top rail",
    (room) => {
      const { screen } = room;
      if (screen === null) throw new Error("every room has a projection");
      if (screen.kind === "feed") {
        expect(screen.width / screen.height).toBeCloseTo(ROOM_FEED.aspect, 2);
      } else {
        // A document's picture takes the screen's shape, within the budgeted range.
        expect(screen.width / screen.height).toBeGreaterThanOrEqual(ROOM_SCREEN.minAspect - 1e-3);
        expect(screen.width / screen.height).toBeLessThanOrEqual(ROOM_SCREEN.aspect + 1e-3);
      }

      expect(screen.y - screen.height / 2).toBeGreaterThan(ROOM_SHELL.skirting.height);
      expect(screen.y + screen.height / 2).toBeLessThan(
        ROOM_SHELL.height - ROOM_SHELL.topRail.height,
      );
      // The bare plaster around it stays clear of the corner post.
      const half = screen.width / 2 + ROOM_SCREEN.plainMarginM;
      expect(Math.abs(screen.at) + half).toBeLessThan(
        ROOM_SHELL.width / 2 - ROOM_SHELL.post.size / 2,
      );
    },
  );

  it("is a feed in the posts room and a document everywhere else", () => {
    for (const room of ROOMS) {
      expect(room.screen?.kind).toBe(room.id === "posts" ? "feed" : "document");
    }
  });

  it("has a dialog only in the contact room", () => {
    for (const room of ROOMS) expect(room.panel !== null).toBe(room.id === "contact");
  });
});
