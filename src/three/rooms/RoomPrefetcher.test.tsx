import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createFlatMaterialSet } from "../materials/createMaterialSet";
import {
  cachedModelLoads,
  discardModelSetIfUnheld,
  holdModelSet,
  releaseModelSet,
} from "../models/modelCache";
import { emptyModelSet, type ModelSet } from "../models/modelSet";
import { INITIAL_NAVIGATION_STATE, useNavigationStore } from "@/store/navigation";

import { RoomPrefetcher } from "./RoomPrefetcher";

const mocks = vi.hoisted(() => ({
  loadModels: vi.fn(),
  acquireRoomBuild: vi.fn(),
  idleTasks: [] as (() => void)[],
}));
vi.mock("../models/loadModels", () => ({ loadModels: mocks.loadModels }));
vi.mock("./roomBuildCache", () => ({ acquireRoomBuild: mocks.acquireRoomBuild }));
vi.mock("./roomGrid", () => ({ getRoomGrid: vi.fn() }));
vi.mock("../core/whenIdle", () => ({
  whenIdle: (task: () => void) => {
    mocks.idleTasks.push(task);
    return () => {
      const index = mocks.idleTasks.indexOf(task);
      if (index >= 0) mocks.idleTasks.splice(index, 1);
    };
  },
}));

/** Every set a test made: the model cache is module state, so each one is cleared away afterwards. */
const made: ModelSet[] = [];

function stubSet(): ModelSet {
  const set = emptyModelSet();
  vi.spyOn(set, "dispose");
  made.push(set);
  return set;
}

/** Walks to the door of the CV house, as the navigation machine does (idle first, so the phase changes). */
function approach(): void {
  act(() => {
    useNavigationStore.setState({ ...INITIAL_NAVIGATION_STATE });
    useNavigationStore.setState({ phase: "approachingDoor", targetHouseId: "cv" });
  });
}

/** Lets the load finish and the callbacks of the prefetcher run. */
async function settle(): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1);
  });
}

describe("RoomPrefetcher", () => {
  const materials = createFlatMaterialSet();

  beforeEach(() => {
    vi.useFakeTimers();
    mocks.idleTasks.length = 0;
    mocks.loadModels.mockReset();
    mocks.acquireRoomBuild.mockReset();
  });
  afterEach(() => {
    for (const set of made.splice(0)) {
      releaseModelSet(set);
      discardModelSetIfUnheld(set);
    }
    useNavigationStore.setState({ ...INITIAL_NAVIGATION_STATE });
    vi.useRealTimers();
  });

  it("loads the furniture for the tier it is given, not any other", async () => {
    const set = stubSet();
    mocks.loadModels.mockResolvedValue(set);
    render(<RoomPrefetcher materials={materials} modelTier="low" />);
    approach();
    await settle();
    expect(mocks.loadModels).toHaveBeenCalledTimes(1);
    expect(mocks.loadModels.mock.calls[0]?.[2]).toBe("low");
  });

  it("does not free the furniture when a request is cancelled and the same room is approached again", async () => {
    const set = stubSet();
    mocks.loadModels.mockResolvedValue(set);
    const view = render(<RoomPrefetcher materials={materials} modelTier="medium" />);

    approach();
    await settle();
    // The first request has the furniture and waits for the idle moment; the visitor turns back
    // and walks to the same door again.
    approach();
    await settle();
    expect(mocks.loadModels).toHaveBeenCalledTimes(1);
    expect(set.dispose).not.toHaveBeenCalled();
    expect(cachedModelLoads()).toBe(1);

    // The second request builds the room from the very same set.
    expect(mocks.idleTasks).toHaveLength(1);
    mocks.idleTasks[0]?.();
    expect(mocks.acquireRoomBuild).toHaveBeenCalledTimes(1);
    expect(mocks.acquireRoomBuild.mock.calls[0]?.[3]).toBe(set);
    // The room build holds the set (as the real cache does); the prefetcher's hold goes back.
    holdModelSet(set);
    await settle();
    expect(set.dispose).not.toHaveBeenCalled();
    view.unmount();
  });

  it("frees the furniture of a room nobody builds once the last request is cancelled", async () => {
    const set = stubSet();
    mocks.loadModels.mockResolvedValue(set);
    const view = render(<RoomPrefetcher materials={materials} modelTier="medium" />);
    approach();
    await settle();
    expect(set.dispose).not.toHaveBeenCalled();
    view.unmount();
    await settle();
    expect(set.dispose).toHaveBeenCalledTimes(1);
    expect(cachedModelLoads()).toBe(0);
  });

  it("frees a load that finishes after its request was cancelled, without touching a newer one", async () => {
    const set = stubSet();
    let finish: (loaded: ModelSet) => void = () => undefined;
    mocks.loadModels.mockReturnValue(
      new Promise<ModelSet>((resolve) => {
        finish = resolve;
      }),
    );
    const view = render(<RoomPrefetcher materials={materials} modelTier="medium" />);
    approach();
    approach();
    finish(set);
    await settle();
    // Two requests share the load; the first was cancelled, the second still wants it.
    expect(set.dispose).not.toHaveBeenCalled();
    expect(mocks.idleTasks).toHaveLength(1);
    view.unmount();
    await settle();
    expect(set.dispose).toHaveBeenCalledTimes(1);
  });
});
