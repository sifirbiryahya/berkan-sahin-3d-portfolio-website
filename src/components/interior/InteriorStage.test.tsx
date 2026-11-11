import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ROOM_TEXT, ROOM_TIMING } from "@/config/interiorRooms";
import { MAIN_CONTENT_ID } from "@/config/site";
import { useNavigationStore } from "@/store/navigation";
import { useRoomStore, type RoomEvent } from "@/store/room";
import { useSceneStore } from "@/store/scene";
import { resetSettingsStoreForTests } from "@/store/settings";

import { InteriorStage } from "./InteriorStage";

vi.mock("@/lib/webgl", () => ({
  canCreateWebGL2: () => true,
  webgl2Supported: () => true,
}));

function resetAll() {
  window.localStorage.clear();
  resetSettingsStoreForTests();
  useNavigationStore.getState().reset();
  useRoomStore.getState().reset();
  useSceneStore.getState().reset();
}

beforeEach(resetAll);
afterEach(() => {
  resetAll();
  vi.useRealTimers();
});

function renderStage(house: "cv" | "about" = "cv") {
  return render(
    <>
      {/* The page's menu (InteriorShell): out of reach behind the panel. */}
      <header data-modal-inert data-testid="menu">
        <a href="#menu">Menü</a>
      </header>
      <main id={MAIN_CONTENT_ID} tabIndex={-1}>
        <InteriorStage house={house} backdrop={<div data-testid="backdrop" />}>
          <h1>CV</h1>
          <a href="#indir">CV&apos;yi İndir</a>
        </InteriorStage>
      </main>
    </>,
  );
}

function room(...events: RoomEvent[]) {
  act(() => {
    for (const event of events) useRoomStore.getState().dispatch(event);
  });
}

const OPEN: RoomEvent = { type: "ROOM_OPENED", houseId: "cv" };
const READY: RoomEvent = { type: "ROOM_READY" };
const AT_SCREEN: RoomEvent = { type: "ZONE_CHANGED", zone: "screen" };
const AT_EXIT: RoomEvent = { type: "ZONE_CHANGED", zone: "exit" };

/** The visitor is on /cv with the scene running (they came from the square). */
function sceneUp() {
  act(() => {
    useSceneStore.getState().enterSquare();
    useSceneStore.getState().setStatus("ready");
    useNavigationStore.getState().dispatch({
      type: "ROUTE_CHANGED",
      pathname: "/cv",
      scene: "ready",
      atMs: 0,
      reduced: false,
    });
  });
}

describe("InteriorStage as the page", () => {
  it("is the plain page: backdrop and content, no toolbar, no dialog", () => {
    renderStage();

    expect(screen.getByRole("heading", { level: 1, name: "CV" })).toBeVisible();
    expect(screen.getByTestId("backdrop").parentElement).not.toHaveAttribute("hidden");
    expect(screen.queryByTestId("room-toolbar")).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("offers the room on a page opened directly: the scene can run, it is just not loaded", () => {
    renderStage();

    expect(screen.getByRole("button", { name: ROOM_TEXT.walkRoom })).toBeInTheDocument();
    expect(useSceneStore.getState().hasEnteredSquare).toBe(false);
  });

  it("does not offer the room once the scene has failed", () => {
    renderStage();

    act(() => useSceneStore.getState().setStatus("failed"));

    expect(screen.queryByRole("button", { name: ROOM_TEXT.walkRoom })).not.toBeInTheDocument();
  });

  it("does not offer a room for a house that has none", () => {
    renderStage("about");
    sceneUp();

    expect(screen.queryByRole("button", { name: ROOM_TEXT.walkRoom })).not.toBeInTheDocument();
  });

  it("offers the room once the scene runs, and shows it on a click", () => {
    renderStage();
    sceneUp();

    fireEvent.click(screen.getByRole("button", { name: ROOM_TEXT.walkRoom }));

    expect(useRoomStore.getState()).toMatchObject({ view: "room", houseId: "cv" });
    expect(screen.getByTestId("room-toolbar")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: ROOM_TEXT.walkRoom })).not.toBeInTheDocument();
    // The button is gone: the keyboard stays on the page.
    expect(document.getElementById(MAIN_CONTENT_ID)).toHaveFocus();
  });
});

describe("InteriorStage as the room", () => {
  it("hides the page and its backdrop and names the room", () => {
    renderStage();
    sceneUp();
    room(OPEN);

    expect(screen.getByTestId("interior-content")).not.toBeVisible();
    expect(screen.getByTestId("backdrop").parentElement).toHaveAttribute("hidden");
    expect(screen.getByRole("heading", { level: 1, name: "CV Odası" })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("keeps the toolbar's buttons off until the room is drawn", () => {
    renderStage();
    sceneUp();
    room(OPEN);

    expect(screen.getByTestId("room-toolbar")).toHaveAttribute("data-room-mode", "loading");
    expect(screen.getByRole("button", { name: ROOM_TEXT.leave })).toBeDisabled();

    room(READY);

    expect(screen.getByTestId("room-toolbar")).toHaveAttribute("data-room-mode", "exploring");
    expect(screen.getByRole("button", { name: ROOM_TEXT.leave })).toBeEnabled();
    expect(screen.getByTestId("room-prompt")).toHaveTextContent(ROOM_TEXT.hint);
  });

  it("asks for a walk to the screen, then offers the panel on the same button", () => {
    renderStage();
    sceneUp();
    room(OPEN, READY);
    const button = screen.getByRole("button", { name: ROOM_TEXT.goToScreen });
    button.focus();

    fireEvent.click(button);
    expect(useRoomStore.getState().request).toMatchObject({ target: "screen" });

    room(AT_SCREEN);
    expect(button).toHaveTextContent("CV'yi aç");
    expect(button).toHaveFocus();
    expect(screen.getByTestId("room-prompt")).toHaveTextContent("Enter: CV'yi aç");
    expect(screen.getByTestId("room-toolbar")).toHaveAttribute("data-room-zone", "screen");
  });

  it("offers the way back into the room in front of the screen: a button and Escape", () => {
    renderStage();
    sceneUp();
    room(OPEN, READY);
    expect(screen.queryByRole("button", { name: ROOM_TEXT.stepBack })).not.toBeInTheDocument();

    room(AT_SCREEN);
    const back = screen.getByRole("button", { name: ROOM_TEXT.stepBack });
    back.focus();
    fireEvent.click(back);

    expect(useRoomStore.getState().request).toMatchObject({ target: "spawn" });
    // The button goes away when the character walks off: the focus is already on its neighbour.
    expect(screen.getByRole("button", { name: "CV'yi aç" })).toHaveFocus();

    const first = useRoomStore.getState().request?.id;
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(useRoomStore.getState().request?.id).not.toBe(first);
    expect(useRoomStore.getState().request).toMatchObject({ target: "spawn" });
  });

  it("does not step back on Escape away from the screen", () => {
    renderStage();
    sceneUp();
    room(OPEN, READY, AT_EXIT);

    fireEvent.keyDown(document.body, { key: "Escape" });

    expect(useRoomStore.getState().request).toBeNull();
  });

  it("opens the page as a modal dialog: named, focused, the scene resting, the toolbar inert", () => {
    renderStage();
    sceneUp();
    room(OPEN, READY, AT_SCREEN);

    fireEvent.click(screen.getByRole("button", { name: "CV'yi aç" }));

    const dialog = screen.getByRole("dialog", { name: "CV" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveFocus();
    expect(screen.getByRole("heading", { level: 1, name: "CV" })).toBeVisible();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(useSceneStore.getState().paused).toBe(true);
    expect(screen.getByTestId("room-toolbar").closest("[inert]")).not.toBeNull();
  });

  it("closes the dialog with Escape and with its button, and hands the focus back", () => {
    renderStage();
    sceneUp();
    room(OPEN, READY, AT_SCREEN);
    fireEvent.click(screen.getByRole("button", { name: "CV'yi aç" }));

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(useSceneStore.getState().paused).toBe(false);
    expect(screen.getByRole("button", { name: "CV'yi aç" })).toHaveFocus();
    expect(screen.getByTestId("interior-content")).not.toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "CV'yi aç" }));
    fireEvent.click(screen.getByRole("button", { name: ROOM_TEXT.closePanel }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps Tab inside the dialog", () => {
    renderStage();
    sceneUp();
    room(OPEN, READY, AT_SCREEN);
    fireEvent.click(screen.getByRole("button", { name: "CV'yi aç" }));
    const first = screen.getByRole("button", { name: ROOM_TEXT.closePanel });
    const last = screen.getByRole("link", { name: "CV'yi İndir" });

    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
    expect(last).toHaveFocus();
  });

  it("Enter does what the place offers: the panel at the screen, the way out at the door", () => {
    renderStage();
    sceneUp();
    room(OPEN, READY, AT_SCREEN);

    fireEvent.keyDown(document.body, { key: "Enter" });
    expect(useRoomStore.getState().panelOpen).toBe(true);

    room({ type: "PANEL_CLOSED" }, AT_EXIT);
    fireEvent.keyDown(document.body, { key: "Enter" });
    expect(useRoomStore.getState().leaving).toBe(true);
    expect(useNavigationStore.getState().phase).toBe("exiting");
  });

  it("leaves Enter to the control that has the focus, and does nothing away from a zone", () => {
    renderStage();
    sceneUp();
    room(OPEN, READY);

    fireEvent.keyDown(document.body, { key: "Enter" });
    expect(useRoomStore.getState()).toMatchObject({ panelOpen: false, leaving: false });

    room(AT_EXIT);
    fireEvent.keyDown(screen.getByRole("button", { name: ROOM_TEXT.pageView }), { key: "Enter" });
    expect(useRoomStore.getState().leaving).toBe(false);
  });

  it("leaves for the square through the navigation machine's own exit", () => {
    renderStage();
    sceneUp();
    room(OPEN, READY);

    fireEvent.click(screen.getByRole("button", { name: ROOM_TEXT.leave }));

    expect(useNavigationStore.getState()).toMatchObject({
      phase: "exiting",
      sequence: { kind: "exit", stage: "cover" },
    });
    expect(screen.getByTestId("room-toolbar")).toHaveAttribute("data-room-mode", "leaving");
    expect(screen.getByRole("button", { name: ROOM_TEXT.leave })).toBeDisabled();
  });

  it("stays in the room when the navigation machine refuses the exit", () => {
    renderStage();
    act(() => {
      useSceneStore.getState().enterSquare();
      useSceneStore.getState().setStatus("ready");
    });
    // The navigation machine is not "inside" (no route was reported): BACK is refused.
    room(OPEN, READY);

    fireEvent.click(screen.getByRole("button", { name: ROOM_TEXT.leave }));

    expect(useRoomStore.getState().leaving).toBe(false);
    expect(useNavigationStore.getState().phase).toBe("idle");
  });

  it("stops taking commands when the menu's own link starts the exit", () => {
    renderStage();
    sceneUp();
    room(OPEN, READY);

    act(() => useNavigationStore.getState().dispatch({ type: "BACK", atMs: 10, reduced: false }));

    expect(useRoomStore.getState().leaving).toBe(true);
  });

  it("goes back to the page view on request, keeping the keyboard on the page", () => {
    renderStage();
    sceneUp();
    room(OPEN, READY);

    fireEvent.click(screen.getByRole("button", { name: ROOM_TEXT.pageView }));

    expect(useRoomStore.getState().view).toBe("page");
    expect(screen.getByTestId("interior-content")).toBeVisible();
    expect(document.getElementById(MAIN_CONTENT_ID)).toHaveFocus();
    expect(screen.getByRole("button", { name: ROOM_TEXT.walkRoom })).toBeInTheDocument();
  });

  it("reads out what happens, in a live region that was there before", () => {
    renderStage();
    const region = screen.getByTestId("room-announcer");
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(region).toBeEmptyDOMElement();
    sceneUp();

    room(OPEN, READY);
    expect(region).toHaveTextContent(`CV Odası ${ROOM_TEXT.announce.entered}`);
    room(AT_SCREEN);
    expect(region).toHaveTextContent(ROOM_TEXT.announce.atScreen);
    room({ type: "ROOM_CLOSED" });
    expect(region).toBeEmptyDOMElement();
  });

  it("reports the free part of the window to the 3D side", () => {
    renderStage();
    sceneUp();
    room(OPEN);

    // jsdom lays nothing out: the stage is measured as an empty box at the origin.
    expect(useRoomStore.getState().insets).toEqual({
      left: 0,
      top: 0,
      right: window.innerWidth,
      bottom: window.innerHeight,
    });
  });
});

describe("InteriorStage keeps the room honest", () => {
  it("gives way to the page when the scene dies", () => {
    renderStage();
    sceneUp();
    room(OPEN, READY);

    act(() => useSceneStore.getState().setStatus("failed"));

    expect(useRoomStore.getState().view).toBe("page");
    expect(screen.getByTestId("interior-content")).toBeVisible();
  });

  it("gives way to the page, and releases the door light, when the room is never drawn", () => {
    vi.useFakeTimers();
    renderStage();
    // Through the door: the entry sequence waits under its light for the page to paint.
    act(() => {
      useSceneStore.getState().enterSquare();
      useSceneStore.getState().setStatus("ready");
      const { dispatch } = useNavigationStore.getState();
      dispatch({ type: "NAV_CLICKED", houseId: "cv" });
      dispatch({ type: "ARRIVED" });
      dispatch({ type: "DOOR_OPENED", atMs: 0, reduced: false });
      dispatch({ type: "SEQUENCE_COMMIT", seqId: 1, atMs: 5000 });
      dispatch({
        type: "ROUTE_CHANGED",
        pathname: "/cv",
        scene: "ready",
        atMs: 5001,
        reduced: false,
      });
    });
    room(OPEN);
    expect(useNavigationStore.getState().sequence?.revealAtMs).toBeNull();

    act(() => vi.advanceTimersByTime(ROOM_TIMING.readyTimeoutMs));

    expect(useRoomStore.getState().view).toBe("page");
    expect(useNavigationStore.getState().sequence?.revealAtMs).not.toBeNull();
  });

  it("does not time out a room that became ready", () => {
    vi.useFakeTimers();
    renderStage();
    sceneUp();
    room(OPEN, READY);

    act(() => vi.advanceTimersByTime(ROOM_TIMING.readyTimeoutMs * 2));

    expect(useRoomStore.getState().view).toBe("room");
  });
});

describe("InteriorStage as a modal dialog", () => {
  function openPanel() {
    renderStage();
    sceneUp();
    room(OPEN, READY, AT_SCREEN);
    fireEvent.click(screen.getByRole("button", { name: "CV'yi aç" }));
    return screen.getByRole("dialog");
  }

  it("puts the menu out of reach while it is open, and gives it back after", () => {
    openPanel();
    const menu = screen.getByTestId("menu");
    expect(menu.inert).toBe(true);

    fireEvent.keyDown(document.body, { key: "Escape" });

    expect(menu.inert).toBe(false);
  });

  it("closes with Escape and keeps Tab inside even when the focus is outside the dialog", () => {
    const dialog = openPanel();
    // A click on the scrim: the focus leaves the dialog.
    (document.activeElement as HTMLElement).blur();
    const first = screen.getByRole("button", { name: ROOM_TEXT.closePanel });

    fireEvent.keyDown(document.body, { key: "Tab" });
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(first).toHaveFocus();

    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("is not acted on from behind: Enter does nothing while another dialog has the keyboard", () => {
    renderStage();
    sceneUp();
    room(OPEN, READY, AT_SCREEN);
    act(() => useSceneStore.getState().setPaused(true));

    fireEvent.keyDown(document.body, { key: "Enter" });
    fireEvent.keyDown(document.body, { key: "Escape" });

    expect(useRoomStore.getState()).toMatchObject({ panelOpen: false, leaving: false });
    expect(useRoomStore.getState().request).toBeNull();
  });

  it("does not take a role=button for a place to press Enter in the room", () => {
    renderStage();
    sceneUp();
    room(OPEN, READY, AT_EXIT);
    const fake = document.createElement("div");
    fake.setAttribute("role", "button");
    document.body.append(fake);

    fireEvent.keyDown(fake, { key: "Enter" });

    expect(useRoomStore.getState().leaving).toBe(false);
    fake.remove();
  });

  it("takes commands again when the exit falls back to the page it started from", () => {
    renderStage();
    sceneUp();
    room(OPEN, READY);
    fireEvent.click(screen.getByRole("button", { name: ROOM_TEXT.leave }));
    expect(useRoomStore.getState().leaving).toBe(true);

    // The route never arrived: the navigation machine puts the visitor back inside the house.
    act(() =>
      useNavigationStore.getState().dispatch({ type: "RESYNC", pathname: "/cv", scene: "ready" }),
    );

    expect(useRoomStore.getState().leaving).toBe(false);
    expect(screen.getByRole("button", { name: ROOM_TEXT.leave })).toBeEnabled();
  });
});
