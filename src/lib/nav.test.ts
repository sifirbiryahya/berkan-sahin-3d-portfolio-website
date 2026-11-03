import { describe, expect, it } from "vitest";

import { isActivePath } from "./nav";

describe("isActivePath", () => {
  it("matches the exact page", () => {
    expect(isActivePath("/cv", "/cv")).toBe(true);
  });

  it("matches subpages of a section", () => {
    expect(isActivePath("/paylasimlar/ilk-yazi", "/paylasimlar")).toBe(true);
  });

  it("does not match a different page that shares a prefix", () => {
    expect(isActivePath("/cvx", "/cv")).toBe(false);
    expect(isActivePath("/hakkimda", "/cv")).toBe(false);
  });

  it("matches the square only on `/`", () => {
    expect(isActivePath("/", "/")).toBe(true);
    expect(isActivePath("/cv", "/")).toBe(false);
  });
});
