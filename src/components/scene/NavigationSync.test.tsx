import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { resetWebgl2Cache } from "@/lib/webgl";
import { useNavigationStore } from "@/store/navigation";
import { useRoomStore } from "@/store/room";
import { useSceneStore } from "@/store/scene";

import { NavigationSync } from "./NavigationSync";

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

function resetAll() {
  useNavigationStore.getState().reset();
  useRoomStore.getState().reset();
  useSceneStore.getState().reset();
  pathname = "/";
}

beforeEach(resetAll);
afterEach(resetAll);

/** The door sequence up to the pushed route, for the house `houseId`. */
function throughTheDoor(houseId: "cv" | "about") {
  const { dispatch } = useNavigationStore.getState();
  dispatch({ type: "NAV_CLICKED", houseId });
  dispatch({ type: "ARRIVED" });
  dispatch({ type: "DOOR_OPENED", atMs: 1000, reduced: false });
  dispatch({ type: "SEQUENCE_COMMIT", seqId: 1, atMs: 2000 });
}

describe("NavigationSync and the walkable room", () => {
  it("opens the room of a house entered through its door, and leaves the first paint to the room", () => {
    const request = vi.fn(() => 1);
    vi.stubGlobal("requestAnimationFrame", request);
    useSceneStore.getState().enterSquare();
    useSceneStore.getState().setStatus("ready");
    throughTheDoor("cv");
    pathname = "/cv";

    render(<NavigationSync />);

    expect(useRoomStore.getState()).toMatchObject({ view: "room", houseId: "cv", ready: false });
    expect(request).not.toHaveBeenCalled();
    expect(useNavigationStore.getState().sequence).toMatchObject({
      stage: "reveal",
      revealAtMs: null,
    });
    vi.unstubAllGlobals();
  });

  it("opens the room of every house entered through its door (docs/adr/0015)", () => {
    vi.stubGlobal(
      "requestAnimationFrame",
      vi.fn(() => 1),
    );
    useSceneStore.getState().enterSquare();
    useSceneStore.getState().setStatus("ready");
    throughTheDoor("about");
    pathname = "/hakkimda";

    render(<NavigationSync />);

    expect(useRoomStore.getState()).toMatchObject({ view: "room", houseId: "about" });
    vi.unstubAllGlobals();
  });

  it("closes the posts room when a post is opened from it: a post is its own page", () => {
    useRoomStore.getState().dispatch({ type: "ROOM_OPENED", houseId: "posts" });
    useRoomStore.getState().dispatch({ type: "ROOM_READY" });
    pathname = "/paylasimlar/bir-yazi";

    render(<NavigationSync />);

    expect(useRoomStore.getState().view).toBe("page");
  });

  it("keeps the page when the page was not reached through the door", () => {
    useSceneStore.getState().enterSquare();
    useSceneStore.getState().setStatus("ready");
    pathname = "/cv";

    render(<NavigationSync />);

    expect(useRoomStore.getState().view).toBe("page");
  });

  it("closes the room when the visitor goes to another page or back to the square", () => {
    useSceneStore.getState().enterSquare();
    useSceneStore.getState().setStatus("ready");
    pathname = "/cv";
    const { rerender } = render(<NavigationSync />);
    useRoomStore.getState().dispatch({ type: "ROOM_OPENED", houseId: "cv" });

    rerender(<NavigationSync />);
    expect(useRoomStore.getState().view).toBe("room");

    pathname = "/hakkimda";
    rerender(<NavigationSync />);
    expect(useRoomStore.getState().view).toBe("page");

    useRoomStore.getState().dispatch({ type: "ROOM_OPENED", houseId: "cv" });
    pathname = "/";
    rerender(<NavigationSync />);
    expect(useRoomStore.getState().view).toBe("page");
  });
});

describe("NavigationSync", () => {
  it("tells the machine a visit straight to an interior page is 'inside'", () => {
    pathname = "/hakkimda";

    render(<NavigationSync />);

    expect(useNavigationStore.getState()).toMatchObject({
      phase: "inside",
      targetHouseId: "about",
      sequence: null,
    });
  });

  it("leaves the machine alone on the square at the start", () => {
    const before = useNavigationStore.getState();

    render(<NavigationSync />);

    expect(useNavigationStore.getState()).toBe(before);
  });

  it("reports the way the scene stands: back to the square with a failed scene is plainly idle", () => {
    pathname = "/cv";
    const { rerender } = render(<NavigationSync />);
    useSceneStore.getState().setStatus("failed");

    pathname = "/";
    rerender(<NavigationSync />);

    expect(useNavigationStore.getState()).toMatchObject({ phase: "idle", sequence: null });
  });

  it("reports a scene that is still loading as pending: the exit waits for it", () => {
    pathname = "/cv";
    const { rerender } = render(<NavigationSync />);
    useSceneStore.getState().setStatus("loading");

    pathname = "/";
    rerender(<NavigationSync />);

    expect(useNavigationStore.getState()).toMatchObject({
      phase: "exiting",
      sequence: { kind: "exit", stage: "waiting" },
    });
  });

  it("follows the browser's back button to the square even though we did not start it", () => {
    pathname = "/iletisim";
    const { rerender } = render(<NavigationSync />);
    useSceneStore.getState().setStatus("ready");

    pathname = "/";
    rerender(<NavigationSync />);

    expect(useNavigationStore.getState()).toMatchObject({
      phase: "exiting",
      targetHouseId: "contact",
      sequence: { stage: "waiting" },
    });
  });
});

describe("NavigationSync and the first paint of the interior", () => {
  it("reports the first paint two animation frames after the page arrived under the light", () => {
    const callbacks: (() => void)[] = [];
    vi.stubGlobal("requestAnimationFrame", (callback: () => void) => callbacks.push(callback));
    vi.stubGlobal("cancelAnimationFrame", () => undefined);
    const { dispatch } = useNavigationStore.getState();
    dispatch({ type: "NAV_CLICKED", houseId: "cv" });
    dispatch({ type: "ARRIVED" });
    dispatch({ type: "DOOR_OPENED", atMs: 1000, reduced: false });
    dispatch({ type: "SEQUENCE_COMMIT", seqId: 1, atMs: 2000 });
    pathname = "/cv";

    render(<NavigationSync />);
    expect(useNavigationStore.getState().sequence).toMatchObject({
      stage: "reveal",
      revealAtMs: null,
    });

    callbacks.shift()?.();
    expect(useNavigationStore.getState().sequence?.revealAtMs).toBeNull();
    callbacks.shift()?.();
    expect(useNavigationStore.getState().sequence?.revealAtMs).not.toBeNull();
    vi.unstubAllGlobals();
  });

  it("asks for no frames when no door sequence brought the page", () => {
    const request = vi.fn(() => 1);
    vi.stubGlobal("requestAnimationFrame", request);
    pathname = "/cv";

    render(<NavigationSync />);

    expect(request).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe("NavigationSync without WebGL2", () => {
  it("treats a scene that was never asked for as dead: the back button gives the 2D menu, no light", async () => {
    vi.resetModules();
    vi.doMock("@/lib/webgl", () => ({ webgl2Supported: () => false }));
    vi.doMock("next/navigation", () => ({ usePathname: () => pathname }));
    const { NavigationSync: Fresh } = await import("./NavigationSync");
    const { useNavigationStore: store } = await import("@/store/navigation");
    pathname = "/cv";
    const { rerender } = render(<Fresh />);

    pathname = "/";
    rerender(<Fresh />);

    expect(store.getState()).toMatchObject({ phase: "idle", sequence: null });
    vi.doUnmock("@/lib/webgl");
  });
});

describe("NavigationSync and the first paint of an interior page", () => {
  it("does not make a test WebGL context there (it costs about 0.3 s)", () => {
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, "getContext");
    resetWebgl2Cache();
    pathname = "/cv";

    render(<NavigationSync />);

    expect(getContext).not.toHaveBeenCalled();
    getContext.mockRestore();
  });
});
