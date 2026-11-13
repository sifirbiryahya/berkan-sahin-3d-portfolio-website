import { describe, expect, it, vi } from "vitest";

import { isLookLocked, lockedDelta, requestLook, type LockTarget } from "./pointerLock";

interface FakeTarget extends LockTarget {
  ownerDocument: { pointerLockElement: unknown };
}

function fakeTarget(request: LockTarget["requestPointerLock"]): FakeTarget {
  return { requestPointerLock: request, ownerDocument: { pointerLockElement: null } };
}

describe("requestLook", () => {
  it("asks for raw movement first", () => {
    const request = vi.fn(() => Promise.resolve());
    requestLook(fakeTarget(request));

    expect(request).toHaveBeenCalledWith({ unadjustedMovement: true });
  });

  it("asks plainly when raw movement is refused", async () => {
    const request = vi.fn((options?: { unadjustedMovement?: boolean }) =>
      options?.unadjustedMovement === true
        ? Promise.reject(new Error("no raw"))
        : Promise.resolve(),
    );
    requestLook(fakeTarget(request));
    await Promise.resolve();
    await Promise.resolve();

    expect(request).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenLastCalledWith();
  });

  it("asks plainly when the option throws, and stays silent when that throws too", () => {
    const request = vi.fn(() => {
      throw new Error("no pointer lock");
    });

    expect(() => requestLook(fakeTarget(request))).not.toThrow();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("works with a browser whose request returns nothing", () => {
    const request = vi.fn(() => undefined);

    expect(() => requestLook(fakeTarget(request))).not.toThrow();
    expect(request).toHaveBeenCalledTimes(1);
  });
});

describe("isLookLocked", () => {
  it("is true only while the document's locked element is the target", () => {
    const target = fakeTarget(() => undefined);

    expect(isLookLocked(target)).toBe(false);
    target.ownerDocument.pointerLockElement = {};
    expect(isLookLocked(target)).toBe(false);
    target.ownerDocument.pointerLockElement = target;
    expect(isLookLocked(target)).toBe(true);
  });
});

describe("lockedDelta", () => {
  it("passes ordinary movement through", () => {
    expect(lockedDelta(12, 200)).toBe(12);
    expect(lockedDelta(-30, 200)).toBe(-30);
  });

  it("limits a spurious leap and ignores what is not a number", () => {
    expect(lockedDelta(5000, 200)).toBe(200);
    expect(lockedDelta(-5000, 200)).toBe(-200);
    expect(lockedDelta(Number.NaN, 200)).toBe(0);
  });
});
