import { describe, expect, it } from "vitest";

import { INTERIOR_ROOMS } from "@/config/interiorRooms";
import { ROOM_SCREEN, ROOM_SCREEN_TEXT } from "@/config/roomScreen";
import { ROOM_SHELL } from "@/config/rooms";
import { about } from "@/content/about";
import { contactPage } from "@/content/contact";
import { cv } from "@/content/cv";
import { aboutProjection } from "@/lib/aboutProjection";
import { contactProjection } from "@/lib/contactProjection";
import { contrastRatio, parseHex } from "@/lib/contrast";
import { cvProjection, type CvProjection } from "@/lib/cvProjection";

import {
  documentAspect,
  fittedSize,
  layoutScreen,
  screenSize,
  wrapText,
  screenUnit,
  type MeasureText,
  type ScreenImage,
  type ScreenText,
} from "./screenLayout";

const projection = cvProjection(cv);
const AA_TEXT = 4.5;
/** A little wider than the site's sans on average, so the real layout fits at least as well. */
const CHAR_WIDTH = 0.56;
const measure: MeasureText = (text, font) => text.length * font.size * CHAR_WIDTH;
const { layout } = ROOM_SCREEN;

const textsOf = (ops: ReturnType<typeof layoutScreen>) =>
  ops.filter((op): op is ScreenText => op.kind === "text");

describe("screenSize", () => {
  it("keeps the projection's shape at every texture width", () => {
    for (const width of Object.values(ROOM_SCREEN.textureWidth)) {
      const size = screenSize(width);

      expect(size.width).toBe(width);
      expect(size.width / size.height).toBeCloseTo(ROOM_SCREEN.aspect, 1);
      expect(Number.isInteger(size.height)).toBe(true);
    }
  });

  it("takes a given shape", () => {
    const size = screenSize(2048, ROOM_SCREEN.minAspect);

    expect(size.width / size.height).toBeCloseTo(ROOM_SCREEN.minAspect, 2);
  });
});

describe("documentAspect", () => {
  it("is the screen's shape, never narrower than the budgeted one", () => {
    expect(documentAspect({ width: 4, height: 2 })).toBe(2);
    expect(documentAspect({ width: 4.2, height: 2.4 })).toBeCloseTo(1.75);
    expect(documentAspect({ width: 1, height: 1 })).toBe(ROOM_SCREEN.minAspect);
  });
});

describe("wrapText", () => {
  const font = { family: "sans" as const, weight: 400, size: 10 };
  // 5.6 px per character: 56 px is ten characters.

  it("keeps a short text on one line", () => {
    expect(wrapText("kısa bir satır", 1000, font, measure)).toEqual(["kısa bir satır"]);
  });

  it("breaks between words, never inside one, and loses no word", () => {
    const text = "Kod yazmak ve test etmek; gerektiğinde iyileştirmek";
    const lines = wrapText(text, 120, font, measure);

    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(" ")).toBe(text);
    for (const line of lines.slice(0, -1)) expect(measure(line, font)).toBeLessThanOrEqual(120);
  });

  it("gives a word too long for any line a line of its own", () => {
    expect(wrapText("a çokçokçokuzunbirsözcük b", 56, font, measure)).toEqual([
      "a",
      "çokçokçokuzunbirsözcük",
      "b",
    ]);
  });

  it("makes nothing of an empty text", () => {
    expect(wrapText("   ", 100, font, measure)).toEqual([]);
  });
});

describe("layoutScreen", () => {
  const cvScreen = INTERIOR_ROOMS.cv?.screen;
  if (cvScreen === null || cvScreen === undefined) throw new Error("the CV room has a projection");
  const size = screenSize(ROOM_SCREEN.textureWidth.high, documentAspect(cvScreen));
  const ops = layoutScreen(projection, size, measure);
  const texts = textsOf(ops);
  const drawn = texts.map((text) => text.text).join(" ");
  const left = size.width * layout.marginX;
  const right = size.width - left;

  it("fills the picture with the background first and fades its edges last", () => {
    expect(ops[0]).toEqual({
      kind: "rect",
      x: 0,
      y: 0,
      width: size.width,
      height: size.height,
      color: ROOM_SCREEN.colors.background,
    });
    expect(ops[ops.length - 1]).toEqual({ kind: "fade", width: size.height * layout.edgeFade });
  });

  it("draws the whole CV: the name, the title, the contact and every line of every section", () => {
    expect(drawn).toContain(projection.name);
    expect(drawn).toContain(projection.title);
    expect(drawn).toContain(cv.profile.contact.email);
    expect(drawn).toContain(cv.profile.contact.phone);
    for (const section of projection.sections) {
      expect(drawn).toContain(section.heading);
      for (const block of section.blocks) {
        const parts =
          block.kind === "entry"
            ? [block.title, ...block.lines]
            : block.kind === "group"
              ? [block.label, block.text]
              : [block.text];
        // Wrapped lines are the text broken at its spaces.
        for (const part of parts) expect(drawn).toContain(part);
      }
    }
  });

  it("puts the contact on the right of the top band", () => {
    const contact = texts.filter((text) => projection.contact.includes(text.text));

    expect(contact).toHaveLength(projection.contact.length);
    for (const line of contact) {
      expect(line.align).toBe("right");
      expect(line.x).toBeCloseTo(right);
      expect(line.y).toBeLessThan(size.height * layout.ruleY);
    }
  });

  it("keeps every line inside the picture and its column", () => {
    for (const text of texts) {
      const width = Math.min(measure(text.text, text), text.maxWidth);
      const start = text.align === "left" ? text.x : text.x - width;
      expect(start).toBeGreaterThanOrEqual(left - 1);
      expect(start + width).toBeLessThanOrEqual(right + 1);
      expect(text.y - text.size).toBeGreaterThanOrEqual(0);
      expect(text.y).toBeLessThanOrEqual(size.height * layout.columnsBottom + 1);
    }
  });

  it("never lets two lines of a column overlap", () => {
    const body = texts.filter((text) => text.y > size.height * layout.columnsTop);
    const columns = new Map<number, ScreenText[]>();
    const columnWidth = (right - left) / projection.columns;
    for (const text of body) {
      const column = Math.floor((text.x - left) / columnWidth);
      columns.set(column, [...(columns.get(column) ?? []), text]);
    }
    expect(columns.size).toBe(projection.columns);
    for (const lines of columns.values()) {
      // A bullet's dot shares its baseline with the first line of its text.
      const baselines = [...new Set(lines.map((line) => line.y))].sort((a, b) => a - b);
      baselines.slice(1).forEach((baseline, index) => {
        const sizes = lines.filter((line) => line.y === baseline).map((line) => line.size);
        expect(baseline - (baselines[index] ?? 0)).toBeGreaterThanOrEqual(Math.max(...sizes));
      });
    }
  });

  it("fits the real CV large enough to read: no more than a few fitting steps", () => {
    const bodySize = screenUnit(size) * layout.bodySize;
    const goalLine = texts.find((text) => cv.profile.goal.startsWith(text.text));

    expect(goalLine?.size ?? 0).toBeGreaterThanOrEqual(bodySize * 0.8);
  });

  it("fits the real CV well above the smallest scale, so it grows a while before anything is cut", () => {
    const bodySize = screenUnit(size) * layout.bodySize;
    const goalLine = texts.find((text) => cv.profile.goal.startsWith(text.text));
    // Room for about a third more content before the smallest scale is reached.
    expect((goalLine?.size ?? 0) / bodySize).toBeGreaterThan(layout.minScale * 1.25);
  });

  it("draws everything smaller rather than cut a longer CV", () => {
    const longer: CvProjection = {
      ...projection,
      sections: projection.sections.map((section) => ({
        ...section,
        blocks: [...section.blocks, ...section.blocks],
      })),
    };
    const longerTexts = textsOf(layoutScreen(longer, size, measure));
    const bodyOf = (list: ScreenText[]) =>
      list.find((text) => cv.profile.goal.startsWith(text.text))?.size ?? 0;

    expect(bodyOf(longerTexts)).toBeLessThan(bodyOf(texts));
    for (const text of longerTexts) {
      expect(text.y).toBeLessThanOrEqual(size.height * layout.columnsBottom + 1);
    }
  });

  it("still lays out a CV too long for any size, its last column running on", () => {
    const huge: CvProjection = {
      ...projection,
      sections: Array.from({ length: 12 }, () => projection.sections).flat(),
    };
    const hugeTexts = textsOf(layoutScreen(huge, size, measure));

    expect(hugeTexts.length).toBeGreaterThan(texts.length);
    // Drawn at the smallest scale, and no smaller.
    expect(Math.min(...hugeTexts.map((text) => text.size))).toBeCloseTo(
      screenUnit(size) * layout.metaSize * layout.minScale,
    );
  });

  it("is the same layout at every texture size", () => {
    const small = textsOf(
      layoutScreen(
        projection,
        screenSize(ROOM_SCREEN.textureWidth.low, documentAspect(cvScreen)),
        measure,
      ),
    );
    const ratio = ROOM_SCREEN.textureWidth.low / ROOM_SCREEN.textureWidth.high;

    expect(small).toHaveLength(texts.length);
    small.forEach((text, index) => {
      expect(text.size / (texts[index]?.size ?? 1)).toBeCloseTo(ratio, 2);
      expect(text.text).toBe(texts[index]?.text);
    });
  });

  it("puts the owner's photo at the left of the top band, the name and the title beside it", () => {
    const photos = ops.filter((op): op is ScreenImage => op.kind === "image");
    const name = texts.find((text) => text.text === projection.name);
    const title = texts.find((text) => text.text === projection.title);

    expect(cv.profile.photo).toBeDefined();
    expect(photos).toHaveLength(1);
    const [photo] = photos;
    expect(name).toBeDefined();
    expect(title).toBeDefined();
    if (photo === undefined || name === undefined || title === undefined) return;
    expect(photo.src).toBe(cv.profile.photo?.src);
    expect(photo.x).toBeCloseTo(left);
    expect(photo.width).toBeCloseTo(photo.height);
    // Inside the band, above the rule.
    expect(photo.y).toBeGreaterThan(0);
    expect(photo.y + photo.height).toBeLessThan(size.height * layout.ruleY);
    // The name and the title start right of it and keep to their half of the band.
    for (const text of [name, title]) {
      expect(text.x).toBeGreaterThan(photo.x + photo.width);
      expect(text.x + text.maxWidth).toBeLessThanOrEqual(left + (right - left) / 2 + 1);
    }
  });

  it("draws no photo for a document without one", () => {
    const withoutPhoto: CvProjection = { ...projection };
    delete withoutPhoto.photo;
    const others = layoutScreen(withoutPhoto, size, measure);

    expect(others.some((op) => op.kind === "image")).toBe(false);
    expect(textsOf(others).find((text) => text.text === projection.name)?.x).toBeCloseTo(left);
  });

  it("marks a list item with the bullet", () => {
    expect(texts.some((text) => text.text === ROOM_SCREEN_TEXT.bullet)).toBe(true);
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
    align: "left",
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

describe("the projection of the CV room", () => {
  const room = INTERIOR_ROOMS.cv;
  const screen = room?.screen;

  it("has the picture's shape and falls on the wall between the skirting and the top rail", () => {
    expect(screen).toBeDefined();
    if (screen === null || screen === undefined) return;
    // Its picture takes its shape: no narrower than the budgeted one, no wider than the others'.
    expect(documentAspect(screen)).toBeCloseTo(screen.width / screen.height, 3);
    expect(screen.width / screen.height).toBeLessThanOrEqual(ROOM_SCREEN.aspect);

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
    // Nothing stands in front of it: no plant or other thing on the floor under the picture.
    const left = screen.at - screen.width / 2;
    const right = screen.at + screen.width / 2;
    const inFront = room?.extraItems.filter(
      (item) =>
        "place" in item &&
        "x" in item.place &&
        item.place.x > left &&
        item.place.x < right &&
        item.place.z < -ROOM_SHELL.depth / 2 + 1,
    );
    expect(inFront).toEqual([]);
  });
});

describe("the About and Contact walls (docs/adr/0015)", () => {
  const size = screenSize(ROOM_SCREEN.textureWidth.low);

  it.each([
    ["about", aboutProjection(about)],
    ["contact", contactProjection(contactPage)],
  ] as const)("%s: fits whole, every word drawn, inside the columns", (_, document) => {
    const texts = textsOf(layoutScreen(document, size, measure));
    const drawn = texts.map((text) => text.text).join(" ");

    for (const section of document.sections) {
      for (const block of section.blocks) {
        if (block.kind === "paragraph" || block.kind === "bullet") {
          for (const word of block.text.split(" ")) expect(drawn).toContain(word);
        }
      }
    }
    for (const text of texts) {
      expect(text.y).toBeLessThanOrEqual(size.height * layout.columnsBottom + 1);
    }
  });
});
