import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useActivityStore, type ActiveUse } from "./activity";

const seesaw: ActiveUse = {
  id: "seesaw:1",
  label: "Tahterevalli",
  startText: "Tahterevalliye binildi.",
};

beforeEach(() => useActivityStore.getState().reset());
afterEach(() => useActivityStore.getState().reset());

describe("the activity store (docs/adr/0019, 12C)", () => {
  it("starts with nothing going on", () => {
    expect(useActivityStore.getState()).toMatchObject({
      districtId: null,
      active: null,
      completed: null,
      request: null,
    });
  });

  it("makes every request a new one, even for the same thing", () => {
    const { requestUse, requestStand } = useActivityStore.getState();
    requestUse("slide");
    const first = useActivityStore.getState().request;
    requestUse("slide");
    const second = useActivityStore.getState().request;
    expect(first).toMatchObject({ kind: "use", usableId: "slide" });
    expect(second).toMatchObject({ kind: "use", usableId: "slide" });
    expect(second?.nonce).toBeGreaterThan(first?.nonce ?? Infinity);
    requestStand();
    expect(useActivityStore.getState().request).toMatchObject({ kind: "stand" });
    expect(useActivityStore.getState().request?.nonce).toBeGreaterThan(second?.nonce ?? Infinity);
  });

  it("does not tell its listeners about what has not changed", () => {
    const { setDistrict, setActive, setCompleted } = useActivityStore.getState();
    setDistrict("park");
    setActive(seesaw);
    setCompleted({ id: "slide", doneText: "Kaydıraktan kayıldı.", count: 1 });
    const listener = vi.fn();
    const stop = useActivityStore.subscribe(listener);
    setDistrict("park");
    setActive({ ...seesaw });
    setCompleted({ id: "slide", doneText: "Kaydıraktan kayıldı.", count: 1 });
    expect(listener).not.toHaveBeenCalled();
    setActive(null);
    setCompleted({ id: "slide", doneText: "Kaydıraktan kayıldı.", count: 2 });
    setDistrict(null);
    expect(listener).toHaveBeenCalledTimes(3);
    stop();
  });

  it("resets", () => {
    const store = useActivityStore.getState();
    store.setDistrict("park");
    store.requestUse("swing");
    store.reset();
    expect(useActivityStore.getState()).toMatchObject({
      districtId: null,
      request: null,
      nonce: 0,
    });
  });
});
