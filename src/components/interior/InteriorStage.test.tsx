import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { INTERIOR_ROOMS, ROOM_TEXT, ROOM_TIMING, type WalkableRoom } from "@/config/interiorRooms";
import { postHref, type HouseId } from "@/config/routes";
import type { FeedProjection } from "@/lib/projection";
import { MAIN_CONTENT_ID } from "@/config/site";
import { useNavigationStore } from "@/store/navigation";
import { useRoomStore, type RoomEvent } from "@/store/room";
import { useRoomContentStore } from "@/store/roomContent";
import { useSceneStore } from "@/store/scene";
import { resetSettingsStoreForTests } from "@/store/settings";

import { InteriorStage } from "./InteriorStage";

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const CV_ROOM = INTERIOR_ROOMS.cv as WalkableRoom;
const CONTACT_ROOM = INTERIOR_ROOMS.contact as WalkableRoom;
const CV_SCREEN_BUTTON = CV_ROOM.text.goToScreen;
const CV_DOWNLOAD_LINK = CV_ROOM.download;
if (CV_SCREEN_BUTTON === null || CV_DOWNLOAD_LINK === null)
  throw new Error("the CV room has a projection button and a download");
const FEED: FeedProjection = {
  heading: "Paylaşımlar",
  subtitle: "Yazılar",
  items: [
    {
      slug: "bir",
      title: "Bir",
      date: "1 Mayıs 2025",
      excerpt: "…",
      coverSrc: "/images/posts/bir.jpg",
      videoSrc: null,
      placeholder: false,
    },
  ],
};

vi.mock("@/lib/webgl", () => ({
  canCreateWebGL2: () => true,
  webgl2Supported: () => true,
  // Asked about already, so the button is there at once.
  webgl2Known: () => true,
  probeWebgl2WhenIdle: () => () => undefined,
}));

function resetAll() {
  window.localStorage.clear();
  resetSettingsStoreForTests();
  useNavigationStore.getState().reset();
  useRoomStore.getState().reset();
  useSceneStore.getState().reset();
  useRoomContentStore.getState().setFeed(null);
  router.push.mockClear();
}

beforeEach(resetAll);
afterEach(() => {
  resetAll();
  vi.useRealTimers();
});

function renderStage(house: HouseId = "cv", feed?: FeedProjection) {
  return render(
    <>
      {/* The page's menu (InteriorShell). */}
      <header data-testid="menu">
        <a href="#menu">Menü</a>
      </header>
      <main id={MAIN_CONTENT_ID} tabIndex={-1}>
        <InteriorStage house={house} backdrop={<div data-testid="backdrop" />} feed={feed}>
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
  it("is the plain page: backdrop and content, no toolbar", () => {
    renderStage();

    expect(screen.getByRole("heading", { level: 1, name: "CV" })).toBeVisible();
    expect(screen.getByTestId("backdrop").parentElement).not.toHaveAttribute("hidden");
    expect(screen.queryByTestId("room-toolbar")).not.toBeInTheDocument();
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

  it("offers the room of every house (docs/adr/0015)", () => {
    for (const house of ["about", "posts", "contact"] satisfies HouseId[]) {
      const { unmount } = renderStage(house);
      sceneUp();

      expect(screen.getByRole("button", { name: ROOM_TEXT.walkRoom })).toBeInTheDocument();
      unmount();
    }
  });

  it("offers no room on a page that is not the house's own (a post)", () => {
    render(
      <InteriorStage house="posts" backdrop={<div />} subpage>
        <h1>Yazı</h1>
      </InteriorStage>,
    );
    sceneUp();

    expect(screen.queryByRole("button", { name: ROOM_TEXT.walkRoom })).not.toBeInTheDocument();
  });

  it("hands the posts' feed to the scene", () => {
    renderStage("posts", FEED);

    expect(useRoomContentStore.getState().feed).toEqual(FEED);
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
    // The CV on the wall is a picture: a screen reader is told where its text is.
    expect(screen.getByText(CV_ROOM.text.textAlternative)).toBeInTheDocument();
    // No panel in the CV room: it shows the CV itself (docs/adr/0014).
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("puts the keyboard on the room's heading when it is ready and the focus was nowhere", () => {
    renderStage();
    sceneUp();
    room(OPEN);
    (document.activeElement as HTMLElement | null)?.blur();

    room(READY);

    expect(screen.getByRole("heading", { level: 1, name: "CV Odası" })).toHaveFocus();
  });

  it("leaves the focus where it is when it is somewhere already", () => {
    renderStage();
    sceneUp();
    room(OPEN);
    const main = document.getElementById(MAIN_CONTENT_ID);
    main?.focus();

    room(READY);

    expect(main).toHaveFocus();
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

  it("offers the CV as a PDF download in the toolbar", () => {
    renderStage();
    sceneUp();
    room(OPEN, READY);

    const link = screen.getByRole("link", { name: CV_DOWNLOAD_LINK.label });
    expect(link).toHaveAttribute("href", CV_DOWNLOAD_LINK.href);
    expect(link).toHaveAttribute("download", CV_DOWNLOAD_LINK.fileName);
  });

  it("walks to the projection on request, and keeps the focus on the button", () => {
    renderStage();
    sceneUp();
    room(OPEN, READY);
    const button = screen.getByRole("button", { name: CV_SCREEN_BUTTON });
    button.focus();

    fireEvent.click(button);

    expect(useRoomStore.getState().request).toMatchObject({ target: "screen" });
    expect(button).toHaveFocus();
    expect(screen.getByTestId("room-toolbar")).toHaveAttribute("data-room-zone", "");
  });

  it("offers the way out in front of the door: the prompt, the button, and Enter", () => {
    renderStage();
    sceneUp();
    room(OPEN, READY, AT_EXIT);

    expect(screen.getByTestId("room-prompt")).toHaveTextContent(`Enter: ${ROOM_TEXT.leave}`);
    expect(screen.getByTestId("room-toolbar")).toHaveAttribute("data-room-zone", "exit");
    fireEvent.keyDown(document.body, { key: "Enter" });

    expect(useRoomStore.getState().leaving).toBe(true);
    expect(useNavigationStore.getState().phase).toBe("exiting");
  });

  it("leaves Enter to the control that has the focus, and does nothing away from the door", () => {
    renderStage();
    sceneUp();
    room(OPEN, READY);

    fireEvent.keyDown(document.body, { key: "Enter" });
    expect(useRoomStore.getState().leaving).toBe(false);

    room(AT_EXIT);
    fireEvent.keyDown(screen.getByRole("button", { name: ROOM_TEXT.pageView }), { key: "Enter" });
    expect(useRoomStore.getState().leaving).toBe(false);
  });

  it("does nothing on Escape: there is no panel to close and no step back", () => {
    renderStage();
    sceneUp();
    room(OPEN, READY, AT_EXIT);

    fireEvent.keyDown(document.body, { key: "Escape" });

    expect(useRoomStore.getState()).toMatchObject({ view: "room", leaving: false, request: null });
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
    expect(region).toHaveTextContent(`${CV_ROOM.label} ${CV_ROOM.text.entered}`);
    room(AT_EXIT);
    expect(region).toHaveTextContent(ROOM_TEXT.announce.atExit);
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

describe("InteriorStage and the keyboard", () => {
  it("is not acted on from behind: Enter does nothing while a dialog has the keyboard", () => {
    renderStage();
    sceneUp();
    room(OPEN, READY, AT_EXIT);
    act(() => useSceneStore.getState().setPaused(true));

    fireEvent.keyDown(document.body, { key: "Enter" });

    expect(useRoomStore.getState().leaving).toBe(false);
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

describe("InteriorStage in the posts room (docs/adr/0015)", () => {
  const SELECTED = { index: 0, count: 2, slug: "bir", title: "Bir" };

  function inPosts() {
    renderStage("posts", FEED);
    sceneUp();
    room({ type: "ROOM_OPENED", houseId: "posts" }, READY);
  }

  it("has no feed buttons: only the way out and the page view, and a prompt that names the keys", () => {
    inPosts();
    room({ type: "FEED_CHANGED", feed: SELECTED });

    const toolbar = screen.getByTestId("room-toolbar");
    const names = Array.from(toolbar.querySelectorAll("button, a")).map((el) => el.textContent);
    expect(names).toEqual([ROOM_TEXT.leave, ROOM_TEXT.pageView]);
    expect(screen.getByTestId("room-prompt")).toHaveTextContent(ROOM_TEXT.feedHint);
  });

  it("opens the selected post with Enter, but not from a control or in front of the door", () => {
    inPosts();
    fireEvent.keyDown(document.body, { key: "Enter" });
    expect(router.push).not.toHaveBeenCalled();

    room({ type: "FEED_CHANGED", feed: SELECTED });
    fireEvent.keyDown(screen.getByRole("button", { name: ROOM_TEXT.pageView }), { key: "Enter" });
    expect(router.push).not.toHaveBeenCalled();

    fireEvent.keyDown(document.body, { key: "Enter" });
    expect(router.push).toHaveBeenCalledWith(postHref("bir"));
    router.push.mockClear();

    room({ type: "ZONE_CHANGED", zone: "exit" });
    fireEvent.keyDown(document.body, { key: "Enter" });
    expect(router.push).not.toHaveBeenCalled();
  });

  it("does not open a post again that was asked for before the toolbar came up", () => {
    renderStage("posts", FEED);
    sceneUp();
    room({ type: "ROOM_OPENED", houseId: "posts" }, READY);
    room({ type: "POST_OPEN_REQUESTED", slug: "bir" });
    expect(router.push).toHaveBeenCalledTimes(1);
    router.push.mockClear();

    // The toolbar is mounted again (the post page's stage, or StrictMode): the request is old.
    room({ type: "ROOM_CLOSED" }, { type: "ROOM_OPENED", houseId: "posts" }, READY);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("opens a post chosen on the wall", () => {
    inPosts();
    room({ type: "POST_OPEN_REQUESTED", slug: "bir" });
    expect(router.push).toHaveBeenCalledWith(postHref("bir"));
  });
});

describe("InteriorStage in the contact room: the form as a dialog (docs/adr/0015)", () => {
  const panel = CONTACT_ROOM.panel;
  if (panel === null) throw new Error("the contact room has a dialog");

  function inContact() {
    renderStage("contact");
    sceneUp();
    room({ type: "ROOM_OPENED", houseId: "contact" }, READY);
  }

  it("opens the page's own content over the room as a modal dialog", () => {
    inContact();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: panel.openLabel }));

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveFocus();
    expect(dialog).toContainElement(screen.getByRole("link", { name: "CV'yi İndir" }));
    // The room's heading steps aside for the page's: one h1 at a time.
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(useSceneStore.getState().paused).toBe(true);
  });

  it("closes on Escape and on its button, the focus back on the toolbar", () => {
    inContact();
    const open = screen.getByRole("button", { name: panel.openLabel });

    fireEvent.click(open);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(open).toHaveFocus();
    expect(useSceneStore.getState().paused).toBe(false);

    fireEvent.click(open);
    fireEvent.click(screen.getByRole("button", { name: panel.closeLabel }));
    expect(useRoomStore.getState().panelOpen).toBe(false);
  });

  it("keeps the menu behind it out of reach while it is open", () => {
    render(<header data-modal-inert data-testid="inert-menu" />);
    inContact();

    fireEvent.click(screen.getByRole("button", { name: panel.openLabel }));
    expect(screen.getByTestId("inert-menu").inert).toBe(true);

    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.getByTestId("inert-menu").inert).toBe(false);
  });
});
