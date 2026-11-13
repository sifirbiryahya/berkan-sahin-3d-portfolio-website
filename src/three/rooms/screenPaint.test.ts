import { describe, expect, it } from "vitest";

import type { ScreenOp } from "./screenLayout";
import { coverCrop, imagesToLoad } from "./screenPaint";

describe("coverCrop", () => {
  it("takes the whole picture when it has the box's shape", () => {
    expect(coverCrop({ width: 100, height: 100 }, { width: 400, height: 400 })).toEqual({
      sx: 0,
      sy: 0,
      sw: 400,
      sh: 400,
    });
  });

  it("crops the sides of a wide picture, centred", () => {
    const crop = coverCrop({ width: 100, height: 100 }, { width: 800, height: 400 });

    expect(crop).toEqual({ sx: 200, sy: 0, sw: 400, sh: 400 });
  });

  it("crops the top and bottom of a tall picture, centred", () => {
    const crop = coverCrop({ width: 200, height: 100 }, { width: 400, height: 800 });

    expect(crop.sw).toBeCloseTo(400);
    expect(crop.sh).toBeCloseTo(200);
    expect(crop.sy).toBeCloseTo(300);
    expect(crop.sx).toBeCloseTo(0);
  });
});

describe("imagesToLoad", () => {
  const image = (src: string): ScreenOp => ({
    kind: "image",
    src,
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    radius: 0,
    frameWidth: 1,
    frameColor: "#000",
    placeholder: "#000",
  });

  it("lists each picture once and nothing else", () => {
    const ops: ScreenOp[] = [
      { kind: "rect", x: 0, y: 0, width: 1, height: 1, color: "#000" },
      image("/images/cv/portrait.jpg"),
      image("/images/cv/portrait.jpg"),
      { kind: "fade", width: 1 },
    ];

    expect(imagesToLoad(ops)).toEqual(["/images/cv/portrait.jpg"]);
  });
});
