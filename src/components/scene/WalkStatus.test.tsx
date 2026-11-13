import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";

import { WalkStatus, walkStatusText } from "./WalkStatus";

function resetAll() {
  useNavigationStore.getState().reset();
  useSceneStore.getState().reset();
}

beforeEach(resetAll);
afterEach(resetAll);

describe("walkStatusText", () => {
  it("names the house while walking to it, and says how to stop", () => {
    expect(walkStatusText("moving", "CV")).toContain("CV");
    expect(walkStatusText("moving", "CV")).toContain("Esc");
  });

  it("speaks for a walk without a house and at the door, and is silent otherwise", () => {
    expect(walkStatusText("moving", undefined)).toContain("Esc");
    expect(walkStatusText("approachingDoor", "CV")).toContain("Kapı");
    for (const phase of ["idle", "inside"]) {
      expect(walkStatusText(phase, "CV")).toBe("");
    }
  });

  it("leaves the door transition to the announcer in the root layout (no double announcement)", () => {
    expect(walkStatusText("entering", "CV")).toBe("");
    expect(walkStatusText("exiting", "CV")).toBe("");
  });
});

describe("WalkStatus", () => {
  it("is a polite live region that is empty until a walk starts", () => {
    useSceneStore.getState().setStatus("ready");
    render(<WalkStatus />);
    expect(screen.getByTestId("walk-status")).toHaveAttribute("aria-live", "polite");
    expect(screen.getByTestId("walk-status")).toHaveTextContent("");

    act(() => useNavigationStore.getState().dispatch({ type: "NAV_CLICKED", houseId: "cv" }));
    expect(screen.getByTestId("walk-status")).toHaveTextContent("CV");
  });

  it("stops the walk on Escape", () => {
    useSceneStore.getState().setStatus("ready");
    render(<WalkStatus />);
    act(() => useNavigationStore.getState().dispatch({ type: "NAV_CLICKED", houseId: "cv" }));

    fireEvent.keyDown(document, { key: "Escape" });

    expect(useNavigationStore.getState()).toMatchObject({ phase: "idle", targetHouseId: null });
    expect(screen.getByTestId("walk-status")).toHaveTextContent("");
  });

  it("leaves the walk alone when something else already used the Escape (a dialog closing)", () => {
    useSceneStore.getState().setStatus("ready");
    render(<WalkStatus />);
    act(() => useNavigationStore.getState().dispatch({ type: "NAV_CLICKED", houseId: "cv" }));

    const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    event.preventDefault();
    document.dispatchEvent(event);

    expect(useNavigationStore.getState().phase).toBe("moving");
  });

  it("offers a Vazgeç button for a walk to a house, which does the same as Escape", () => {
    useSceneStore.getState().setStatus("ready");
    render(<WalkStatus />);
    expect(screen.queryByRole("button", { name: /Vazgeç/ })).toBeNull();

    act(() => useNavigationStore.getState().dispatch({ type: "NAV_CLICKED", houseId: "cv" }));
    fireEvent.click(screen.getByRole("button", { name: /Vazgeç/ }));

    expect(useNavigationStore.getState().phase).toBe("idle");
    expect(screen.queryByRole("button", { name: /Vazgeç/ })).toBeNull();
  });

  it("keeps the keyboard on the page when the button it was on goes away", () => {
    const main = document.createElement("main");
    main.id = "icerik";
    main.tabIndex = -1;
    document.body.append(main);
    useSceneStore.getState().setStatus("ready");
    render(<WalkStatus />);
    act(() => useNavigationStore.getState().dispatch({ type: "NAV_CLICKED", houseId: "cv" }));

    screen.getByRole("button", { name: /Vazgeç/ }).focus();
    fireEvent.click(screen.getByRole("button", { name: /Vazgeç/ }));

    expect(main).toHaveFocus();
    main.remove();
  });

  it("puts Vazgeç below the 44 px gear of the square at every width, not on top of it", () => {
    useSceneStore.getState().setStatus("ready");
    render(<WalkStatus />);
    act(() => useNavigationStore.getState().dispatch({ type: "NAV_CLICKED", houseId: "cv" }));

    const corner = document.querySelector("[data-walk-cancel]");
    // The gear ends at 3.75 rem (phone) or 4.25 rem (sm); the button starts below at 7 rem or 5.25 rem.
    expect(corner?.className).toContain("top-[max(7rem,");
    expect(corner?.className).toContain("sm:top-[max(5.25rem,");
    expect(corner?.className).not.toMatch(/(^|\s)sm:top-6(\s|$)/);
  });

  it("has no Vazgeç button for a walk to the ground, but Escape still stops it", () => {
    useSceneStore.getState().setStatus("ready");
    render(<WalkStatus />);
    act(() => useNavigationStore.getState().dispatch({ type: "CLICK_GROUND" }));

    expect(screen.queryByRole("button", { name: /Vazgeç/ })).toBeNull();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(useNavigationStore.getState().phase).toBe("idle");
  });

  it("ignores Escape once the door sequence runs (it plays to the end)", () => {
    useSceneStore.getState().setStatus("ready");
    render(<WalkStatus />);
    act(() => {
      const { dispatch } = useNavigationStore.getState();
      dispatch({ type: "NAV_CLICKED", houseId: "cv" });
      dispatch({ type: "ARRIVED" });
      dispatch({ type: "DOOR_OPENED", atMs: 1000, reduced: false });
    });
    expect(screen.getByTestId("walk-status")).toHaveTextContent("");
    expect(screen.queryByRole("button", { name: /Vazgeç/ })).toBeNull();

    fireEvent.keyDown(document, { key: "Escape" });

    expect(useNavigationStore.getState().phase).toBe("entering");
  });

  describe("a walk waiting for the exit to end", () => {
    function startExit(): void {
      act(() => {
        const { dispatch } = useNavigationStore.getState();
        dispatch({
          type: "ROUTE_CHANGED",
          pathname: "/cv",
          scene: "ready",
          atMs: 1,
          reduced: false,
        });
        dispatch({ type: "BACK", atMs: 2, reduced: false });
      });
      expect(useNavigationStore.getState().phase).toBe("exiting");
    }

    it("is announced once it is saved, and the live region empties when it is dropped", () => {
      useSceneStore.getState().setStatus("ready");
      render(<WalkStatus />);
      startExit();
      expect(screen.getByTestId("walk-status")).toHaveTextContent("");

      act(() =>
        useNavigationStore
          .getState()
          .dispatch({ type: "QUEUE_REQUEST", request: { kind: "ground", x: 1, z: 2 } }),
      );

      expect(screen.getByTestId("walk-status")).toHaveTextContent(
        "Hedef kaydedildi; yürüyüş birazdan başlayacak.",
      );
      expect(screen.queryByRole("button", { name: /Vazgeç/ })).toBeNull();

      fireEvent.keyDown(document, { key: "Escape" });

      expect(screen.getByTestId("walk-status")).toHaveTextContent("");
    });

    it("Escape drops only the request: the exit goes on", () => {
      useSceneStore.getState().setStatus("ready");
      render(<WalkStatus />);
      startExit();
      act(() =>
        useNavigationStore
          .getState()
          .dispatch({ type: "QUEUE_REQUEST", request: { kind: "home" } }),
      );
      const { sequence } = useNavigationStore.getState();

      fireEvent.keyDown(document, { key: "Escape" });

      expect(useNavigationStore.getState()).toMatchObject({ phase: "exiting", queued: null });
      expect(useNavigationStore.getState().sequence).toBe(sequence);
    });

    it("leaves Escape alone during the exit when nothing is waiting", () => {
      useSceneStore.getState().setStatus("ready");
      render(<WalkStatus />);
      startExit();
      const before = useNavigationStore.getState();

      fireEvent.keyDown(document, { key: "Escape" });

      expect(useNavigationStore.getState()).toBe(before);
    });

    it("hands over to the walking message when the walk starts", () => {
      useSceneStore.getState().setStatus("ready");
      render(<WalkStatus />);
      act(() => {
        useNavigationStore.setState({
          ...useNavigationStore.getState(),
          phase: "moving",
          destination: "ground",
          queued: null,
        });
      });
      expect(screen.getByTestId("walk-status")).toHaveTextContent("Karakter yürüyor");
    });
  });

  it("walkStatusText: the queued message belongs to the exit only", () => {
    expect(walkStatusText("exiting", "CV", true)).toBe(
      "Hedef kaydedildi; yürüyüş birazdan başlayacak.",
    );
    expect(walkStatusText("exiting", "CV", false)).toBe("");
    expect(walkStatusText("idle", undefined, true)).toBe("");
  });

  it("leaves Escape alone when nobody is walking", () => {
    useSceneStore.getState().setStatus("ready");
    render(<WalkStatus />);
    const before = useNavigationStore.getState();

    fireEvent.keyDown(document, { key: "Escape" });

    expect(useNavigationStore.getState()).toBe(before);
  });
});

describe("WalkStatus and the districts (docs/adr/0019)", () => {
  it("offers Vazgeç on a walk to a district and says when the character has arrived", () => {
    useSceneStore.getState().setStatus("ready");
    render(<WalkStatus />);
    act(() => useNavigationStore.getState().dispatch({ type: "GO_DISTRICT", districtId: "park" }));
    expect(screen.getByTestId("walk-status")).toHaveTextContent("Park");
    expect(screen.getByRole("button", { name: /Vazgeç/ })).toBeInTheDocument();

    act(() => useNavigationStore.getState().dispatch({ type: "ARRIVED" }));
    expect(screen.getByTestId("walk-status")).toHaveTextContent("Park bölgesine varıldı.");
    expect(screen.queryByRole("button", { name: /Vazgeç/ })).toBeNull();
  });
});
