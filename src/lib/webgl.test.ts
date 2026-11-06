import { afterEach, describe, expect, it, vi } from "vitest";

import { canCreateWebGL2, type CanvasFactory } from "./webgl";

function factoryWith(getContext: (kind: string) => unknown): CanvasFactory {
  return {
    createElement: () => ({ getContext }) as unknown as HTMLCanvasElement,
  };
}

describe("canCreateWebGL2", () => {
  it("is true when a webgl2 context can be created, and releases it", () => {
    const loseContext = vi.fn();
    const context = { getExtension: () => ({ loseContext }) };

    expect(canCreateWebGL2(factoryWith(() => context))).toBe(true);
    expect(loseContext).toHaveBeenCalledTimes(1);
  });

  it("asks for webgl2 specifically", () => {
    const getContext = vi.fn(() => null);

    canCreateWebGL2(factoryWith(getContext));

    expect(getContext).toHaveBeenCalledWith("webgl2");
  });

  it("is false when no context is available", () => {
    expect(canCreateWebGL2(factoryWith(() => null))).toBe(false);
  });

  it("is false when creating the context throws", () => {
    expect(
      canCreateWebGL2(
        factoryWith(() => {
          throw new Error("blocked");
        }),
      ),
    ).toBe(false);
  });

  it("copes with a context that has no lose-context extension", () => {
    expect(canCreateWebGL2(factoryWith(() => ({ getExtension: () => null })))).toBe(true);
  });
});

describe("webgl2Supported", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("asks the browser once and remembers the answer (creating a context is not free)", async () => {
    const createElement = vi.fn(() => ({ getContext: () => null }));
    vi.stubGlobal("document", { createElement });
    const { webgl2Supported, resetWebgl2Cache } = await import("./webgl");
    resetWebgl2Cache();

    expect(webgl2Supported()).toBe(false);
    expect(webgl2Supported()).toBe(false);
    expect(createElement).toHaveBeenCalledTimes(1);

    resetWebgl2Cache();
    expect(webgl2Supported()).toBe(false);
    expect(createElement).toHaveBeenCalledTimes(2);
  });
});
