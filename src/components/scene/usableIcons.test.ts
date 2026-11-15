import { describe, expect, it } from "vitest";

import { ALL_USABLES } from "@/config/usables";

import { FALLBACK_USABLE_ICON, USABLE_ICONS, usableIcon } from "./usableIcons";

describe("usable icons", () => {
  it("gives every usable of every district an icon of its own", () => {
    const missing = ALL_USABLES.filter((usable) => !(usable.id in USABLE_ICONS)).map(
      (usable) => usable.id,
    );
    expect(missing).toEqual([]);
  });

  it("has no entry for a usable that does not exist", () => {
    const ids = new Set(ALL_USABLES.map((usable) => usable.id));
    expect(Object.keys(USABLE_ICONS).filter((id) => !ids.has(id))).toEqual([]);
  });

  it("falls back for an unknown id", () => {
    expect(usableIcon("no-such-usable")).toBe(FALLBACK_USABLE_ICON);
    expect(usableIcon("boat")).toBe(USABLE_ICONS.boat);
  });
});
