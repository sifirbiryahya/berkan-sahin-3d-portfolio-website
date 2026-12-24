import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PERFORMANCE_MAX_SWINGS, PERFORMANCE_START_DELAY_MS } from "@/config/scene";
import { useSceneStore } from "@/store/scene";
import { resetSettingsStoreForTests, useSettingsStore } from "@/store/settings";

import { QualityController } from "./QualityController";
import { QualityGuard } from "./QualityGuard";

interface MonitorProps {
  onDecline: () => void;
  onIncline: () => void;
}

// The real monitor measures frames inside a Canvas; here it only hands over its callbacks.
const monitor = vi.hoisted(() => ({ mounted: 0, props: null as MonitorProps | null }));

vi.mock("@react-three/drei", async () => {
  const { useEffect } = await import("react");
  return {
    PerformanceMonitor: (props: MonitorProps) => {
      useEffect(() => {
        monitor.mounted += 1;
        monitor.props = props;
        return () => {
          monitor.mounted -= 1;
        };
      });
      return null;
    },
  };
});

vi.mock("./deviceCapability", () => ({
  useDeviceCapability: () => ({ deviceMemoryGb: 8, maxTextureSize: 16384 }),
}));

function startScene(overrides: { quality?: "low" | "medium" | "high" | null; touch?: boolean }) {
  const scene = useSceneStore.getState();
  scene.setTouch(overrides.touch ?? false);
  scene.setOverrides({ quality: overrides.quality ?? null, fxOff: false });
  scene.setStatus("ready");
}

async function arm() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(PERFORMANCE_START_DELAY_MS + 1);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  monitor.mounted = 0;
  monitor.props = null;
  useSceneStore.getState().reset();
  resetSettingsStoreForTests();
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  useSceneStore.getState().reset();
  resetSettingsStoreForTests();
  window.localStorage.clear();
});

describe("QualityGuard", () => {
  it("measures once the scene has been ready for a while, in Otomatik", async () => {
    startScene({});
    render(<QualityGuard />);
    expect(monitor.mounted).toBe(0);
    await arm();
    expect(monitor.mounted).toBe(1);
  });

  it("steps down and up like it always did in Otomatik", async () => {
    startScene({});
    useSceneStore.getState().setQuality("medium");
    render(<QualityGuard />);
    await arm();

    act(() => monitor.props?.onIncline());
    expect(useSceneStore.getState().quality).toBe("high");
    act(() => monitor.props?.onDecline());
    expect(useSceneStore.getState().quality).toBe("medium");
    act(() => monitor.props?.onDecline());
    expect(useSceneStore.getState().quality).toBe("low");
  });

  it("is not mounted at all when the visitor locked a tier, and never changes it", async () => {
    startScene({});
    useSettingsStore.getState().setQuality("low");
    useSceneStore.getState().setQuality("low");
    render(<QualityGuard />);
    await arm();
    expect(monitor.mounted).toBe(0);
    expect(useSceneStore.getState().quality).toBe("low");
  });

  it("starts measuring again when the visitor goes back to Otomatik", async () => {
    startScene({});
    useSettingsStore.getState().setQuality("high");
    useSceneStore.getState().setQuality("high");
    render(<QualityGuard />);
    await arm();
    expect(monitor.mounted).toBe(0);

    act(() => useSettingsStore.getState().setQuality("auto"));
    expect(monitor.mounted).toBe(1);
    act(() => monitor.props?.onDecline());
    expect(useSceneStore.getState().quality).toBe("medium");
  });

  it("leaves a computer that simply stays fast on high", async () => {
    startScene({});
    useSceneStore.getState().setQuality("medium");
    render(<QualityGuard />);
    await arm();
    for (let report = 0; report < 20; report += 1) act(() => monitor.props?.onIncline());
    expect(useSceneStore.getState().quality).toBe("high");
    expect(monitor.mounted).toBe(1);
  });

  it("stays on the lower tier after too many swings, and keeps measuring", async () => {
    startScene({});
    useSceneStore.getState().setQuality("medium");
    render(<QualityGuard />);
    await arm();
    for (let report = 0; report <= PERFORMANCE_MAX_SWINGS; report += 1) {
      act(() => (report % 2 === 0 ? monitor.props?.onIncline() : monitor.props?.onDecline()));
      expect(monitor.mounted).toBe(1);
    }
    expect(useSceneStore.getState().quality).toBe("medium");
    act(() => monitor.props?.onIncline());
    expect(monitor.mounted).toBe(1);
    expect(useSceneStore.getState().quality).toBe("medium");
  });

  it("still steps down a device that slows after the swings, and never up again", async () => {
    startScene({});
    useSceneStore.getState().setQuality("medium");
    render(<QualityGuard />);
    await arm();
    for (let report = 0; report <= PERFORMANCE_MAX_SWINGS + 1; report += 1) {
      act(() => (report % 2 === 0 ? monitor.props?.onIncline() : monitor.props?.onDecline()));
    }
    act(() => monitor.props?.onDecline());
    expect(useSceneStore.getState().quality).toBe("low");
    for (let report = 0; report < 5; report += 1) act(() => monitor.props?.onIncline());
    expect(useSceneStore.getState().quality).toBe("low");
  });

  it("with a ?quality= override only steps down", async () => {
    startScene({ quality: "medium" });
    useSceneStore.getState().setQuality("medium");
    render(<QualityGuard />);
    await arm();

    act(() => monitor.props?.onIncline());
    expect(useSceneStore.getState().quality).toBe("medium");
    act(() => monitor.props?.onDecline());
    expect(useSceneStore.getState().quality).toBe("low");
  });

  it("a touch device does not step up", async () => {
    startScene({ touch: true });
    useSceneStore.getState().setQuality("low");
    render(<QualityGuard />);
    await arm();
    act(() => monitor.props?.onIncline());
    expect(useSceneStore.getState().quality).toBe("low");
  });
});

describe("QualityController", () => {
  it("applies a manual tier at once and keeps the other tier on Otomatik", () => {
    startScene({});
    useSceneStore.getState().setQuality("medium");
    render(<QualityController />);

    act(() => useSettingsStore.getState().setQuality("high"));
    expect(useSceneStore.getState().quality).toBe("high");
    act(() => useSettingsStore.getState().setQuality("low"));
    expect(useSceneStore.getState().quality).toBe("low");
    act(() => useSettingsStore.getState().setQuality("auto"));
    expect(useSceneStore.getState().quality).toBe("low");
  });

  it("a change in the panel replaces the ?quality= override; just looking does not", () => {
    startScene({ quality: "high" });
    useSceneStore.getState().setQuality("high");
    render(<QualityController />);
    expect(useSceneStore.getState().qualityOverride).toBe("high");

    act(() => useSettingsStore.getState().setQuality("low"));
    expect(useSceneStore.getState().qualityOverride).toBeNull();
    expect(useSceneStore.getState().quality).toBe("low");
  });
});
