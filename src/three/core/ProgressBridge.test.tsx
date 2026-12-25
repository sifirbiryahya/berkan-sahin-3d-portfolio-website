import { useProgress } from "@react-three/drei";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useSceneStore } from "@/store/scene";

import { ProgressBridge } from "./ProgressBridge";

/**
 * Moves drei's loading store on while it renders, as a room does: `use(loadRoomModels(...))` starts
 * a load during the render, and three's loading manager writes to that store at once.
 */
function LoadsWhileRendering({ progress }: { progress: number }) {
  useProgress.setState({ progress });
  return null;
}

beforeEach(() => {
  useSceneStore.getState().reset();
  useProgress.setState({ progress: 0 });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("ProgressBridge", () => {
  it("takes a load started while another component renders without an update of its own", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { rerender } = render(<ProgressBridge />);
    rerender(
      <>
        <ProgressBridge />
        <LoadsWhileRendering progress={40} />
      </>,
    );
    expect(error).not.toHaveBeenCalled();
    expect(useSceneStore.getState().progress).toBeGreaterThan(0);
  });

  it("reports the textures' progress to the loading percentage, until it goes", () => {
    const { unmount } = render(<ProgressBridge />);
    act(() => useProgress.setState({ progress: 50 }));
    const half = useSceneStore.getState().progress;
    expect(half).toBeGreaterThan(0);
    unmount();
    useProgress.setState({ progress: 100 });
    expect(useSceneStore.getState().progress).toBe(half);
  });
});
