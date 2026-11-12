import { describe, expect, it } from "vitest";

import { INTERIOR_ROOMS } from "@/config/interiorRooms";
import { ROOM_SCREEN, ROOM_SCREEN_TEXT } from "@/config/roomScreen";
import { ROOM_SHELL } from "@/config/rooms";
import { cv } from "@/content/cv";
import { contrastRatio, parseHex } from "@/lib/contrast";
import { screenSummary } from "@/lib/screenSummary";

import { fittedSize, layoutScreen, screenSize, type ScreenText } from "./screenLayout";

const summary = screenSummary(cv);
const AA_TEXT = 4.5;

describe("screenSize", () => {
  it("keeps the screen's shape at every texture width", () => {
    for (const width of Object.values(ROOM_SCREEN.textureWidth)) {
      const size = screenSize(width);

      expect(size.width).toBe(width);
      expect(size.width / size.height).toBeCloseTo(ROOM_SCREEN.aspect, 1);
      expect(Number.isInteger(size.height)).toBe(true);
    }
  });
});

describe("layoutScreen", () => {
  const size = screenSize(ROOM_SCREEN.textureWidth.high);
  const ops = layoutScreen(summary, size);
  const texts = ops.filter((op): op is ScreenText => op.kind === "text");

  it("starts by filling the whole picture with the background", () => {
    expect(ops[0]).toEqual({
      kind: "rect",
      x: 0,
      y: 0,
      width: size.width,
      height: size.height,
      color: ROOM_SCREEN.colors.background,
    });
  });

  it("shows the name, the title, a label and a value per row, and the closing line", () => {
    const shown = texts.map((text) => text.text);

    expect(shown[0]).toBe(summary.name);
    expect(shown[1]).toBe(summary.title);
    for (const row of summary.rows) {
      expect(shown).toContain(row.label);
      expect(shown).toContain(row.value);
    }
    expect(shown[shown.length - 1]).toBe(ROOM_SCREEN_TEXT.hint);
    expect(texts).toHaveLength(2 + summary.rows.length * 2 + 1);
  });

  it("keeps every line inside the picture, top to bottom in reading order", () => {
    let previous = 0;
    for (const text of texts) {
      expect(text.x).toBeGreaterThan(0);
      expect(text.x + text.maxWidth).toBeLessThan(size.width);
      expect(text.y - text.size).toBeGreaterThanOrEqual(0);
      expect(text.y).toBeLessThan(size.height);
      expect(text.y).toBeGreaterThan(previous);
      previous = text.y;
    }
  });

  it("never lets two lines overlap", () => {
    texts.slice(1).forEach((text, index) => {
      const above = texts[index];
      expect(text.y - text.size).toBeGreaterThanOrEqual(above?.y ?? 0);
    });
  });

  it("scales with the picture: the same layout at every size", () => {
    const small = layoutScreen(summary, screenSize(ROOM_SCREEN.textureWidth.low)).filter(
      (op): op is ScreenText => op.kind === "text",
    );
    const ratio = ROOM_SCREEN.textureWidth.low / ROOM_SCREEN.textureWidth.high;

    small.forEach((text, index) => {
      expect(text.size / (texts[index]?.size ?? 1)).toBeCloseTo(ratio, 2);
      expect(text.text).toBe(texts[index]?.text);
    });
  });

  it("carries nothing but the summary: no contact details", () => {
    const everything = texts.map((text) => text.text).join(" ");

    expect(everything).not.toContain(cv.profile.contact.email);
    expect(everything).not.toContain(cv.profile.contact.phone);
  });

  it("uses text colours that pass AA on the background", () => {
    const background = parseHex(ROOM_SCREEN.colors.background);

    for (const color of new Set(texts.map((text) => text.color))) {
      expect(contrastRatio(parseHex(color), background)).toBeGreaterThanOrEqual(AA_TEXT);
    }
  });
});

describe("fittedSize", () => {
  const text: ScreenText = {
    kind: "text",
    text: "x",
    x: 0,
    y: 0,
    size: 40,
    minSize: 22,
    maxWidth: 400,
    family: "sans",
    weight: 400,
    color: "#fff",
  };

  it("leaves a line that fits alone", () => {
    expect(fittedSize(text, 399)).toBe(40);
    expect(fittedSize(text, 0)).toBe(40);
  });

  it("shrinks a line that is too long in proportion", () => {
    expect(fittedSize(text, 500)).toBeCloseTo(32);
  });

  it("stops at the smallest size", () => {
    expect(fittedSize(text, 4000)).toBe(22);
  });
});

describe("the projection screen of the CV room", () => {
  const room = INTERIOR_ROOMS.cv;
  const screen = room?.screen;

  it("has the picture's shape and falls on the wall between the skirting and the top rail", () => {
    expect(screen).toBeDefined();
    if (screen === null || screen === undefined) return;
    expect(screen.width / screen.height).toBeCloseTo(ROOM_SCREEN.aspect, 3);

    const bottom = screen.y - screen.height / 2;
    const top = screen.y + screen.height / 2;
    expect(bottom).toBeGreaterThan(ROOM_SHELL.skirting.height);
    expect(top).toBeLessThan(ROOM_SHELL.height - ROOM_SHELL.topRail.height);
    // The bare plaster around it stays clear of the corner post.
    const half = screen.width / 2 + ROOM_SCREEN.plainMarginM;
    expect(Math.abs(screen.at) + half).toBeLessThan(
      ROOM_SHELL.width / 2 - ROOM_SHELL.post.size / 2,
    );
    // A projection, not a screen: no casing around it.
    expect(room?.extraItems.some((item) => item.kind === "screenCase")).toBe(false);
  });
});
