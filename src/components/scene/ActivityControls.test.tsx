import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { GYM_USABLE_GROUPS, GYM_USABLES } from "@/config/gym/usables";
import { PARK_USABLES } from "@/config/park";
import { ACTIVITY_TEXT, STAND_UP_TEXT, VEHICLE_TEXT, usableButtonLabel } from "@/config/usables";
import { useActivityStore } from "@/store/activity";
import { useSceneStore } from "@/store/scene";

import { ActivityMenu } from "./ActivityControls";
import { ActivityStatus, activityAnnouncement } from "./ActivityStatus";

function resetStores() {
  useActivityStore.getState().reset();
  useSceneStore.getState().reset();
}

beforeEach(resetStores);
afterEach(resetStores);

function readyInPark() {
  act(() => {
    useSceneStore.getState().setStatus("ready");
    useActivityStore.getState().setDistrict("park");
  });
}

function menu() {
  render(<ActivityMenu />);
  return screen.queryByRole("button", { name: "Aletler" });
}

const SEESAW_USE = {
  id: "seesaw:1",
  label: "Tahterevalli",
  startText: "Tahterevalliye binildi.",
};

describe("ActivityMenu (docs/adr/0019, 12C)", () => {
  it("is not there without the 3D scene or outside the districts, and is in the garden and the park", () => {
    expect(menu()).toBeNull();
    act(() => useSceneStore.getState().setStatus("ready"));
    expect(screen.queryByRole("button", { name: "Aletler" })).toBeNull();
    // The garden lists its benches since stage 15E' (they are seats).
    act(() => useActivityStore.getState().setDistrict("garden"));
    expect(screen.getByRole("button", { name: "Aletler" })).toBeInTheDocument();
    act(() => useActivityStore.getState().setDistrict("park"));
    expect(screen.getByRole("button", { name: "Aletler" })).toBeInTheDocument();
  });

  it("opens the list of the park, focusing the first, with names that start with the visible one", () => {
    readyInPark();
    const toggle = menu();
    if (!toggle) throw new Error("no menu");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const list = screen.getByRole("list", { name: ACTIVITY_TEXT.listLabel });
    expect(toggle.getAttribute("aria-controls")).toBe(list.id);
    const options = PARK_USABLES.map((usable) =>
      screen.getByRole("button", { name: usableButtonLabel(usable) }),
    );
    expect(document.activeElement).toBe(options[0]);
    for (const [index, option] of options.entries()) {
      // The visible name first, then (for screen readers) what happens.
      expect(option.textContent?.startsWith(PARK_USABLES[index]?.label ?? "-")).toBe(true);
    }
    expect(screen.getByRole("button", { name: "Kaydırak: karakter kayar" })).toBeInTheDocument();
  });

  it("shows an icon before each name and marks an English name as such (WCAG 3.1.2)", () => {
    readyInPark();
    const toggle = menu();
    if (!toggle) throw new Error("no menu");
    fireEvent.click(toggle);
    for (const usable of PARK_USABLES) {
      const option = screen.getByRole("button", { name: usableButtonLabel(usable) });
      expect(option.querySelector("svg[aria-hidden='true']")).not.toBeNull();
      const name = screen.getByText(usable.label);
      if (usable.labelLang === undefined) expect(name).not.toHaveAttribute("lang");
      else expect(name).toHaveAttribute("lang", usable.labelLang);
    }
    expect(screen.getByText("Monkey bar")).toHaveAttribute("lang", "en");
  });

  it("splits the gym's long list under headings, in one list the arrows run through", () => {
    act(() => {
      useSceneStore.getState().setStatus("ready");
      useActivityStore.getState().setDistrict("gym");
    });
    const toggle = menu();
    if (!toggle) throw new Error("no menu");
    fireEvent.click(toggle);
    for (const heading of Object.values(GYM_USABLE_GROUPS)) {
      const entries = within(screen.getByRole("list", { name: heading })).getAllByRole("button");
      expect(entries.map((entry) => entry.getAttribute("data-usable"))).toEqual(
        GYM_USABLES.filter((usable) => usable.group === heading).map((usable) => usable.id),
      );
    }
    const list = screen.getByRole("list", { name: ACTIVITY_TEXT.listLabel });
    for (const usable of GYM_USABLES) {
      expect(document.activeElement?.getAttribute("data-usable")).toBe(usable.id);
      fireEvent.keyDown(list, { key: "ArrowDown" });
    }
  });

  it("hints that the list goes on, until its end is reached", () => {
    readyInPark();
    const toggle = menu();
    if (!toggle) throw new Error("no menu");
    fireEvent.click(toggle);
    const panel = screen.getByRole("list", { name: ACTIVITY_TEXT.listLabel }).parentElement;
    if (!panel) throw new Error("no panel");
    const hint = () => panel.querySelector("[data-more-below]");
    // jsdom has no layout: a panel of 100 px with 300 px in it.
    Object.defineProperties(panel, {
      clientHeight: { value: 100 },
      scrollHeight: { value: 300 },
    });
    fireEvent.scroll(panel);
    expect(hint()).not.toBeNull();
    panel.scrollTop = 200;
    fireEvent.scroll(panel);
    expect(hint()).toBeNull();
  });

  it("moves with the arrows, Home and End, and closes on Escape with the focus back on the button", () => {
    readyInPark();
    const toggle = menu();
    if (!toggle) throw new Error("no menu");
    fireEvent.click(toggle);
    const list = screen.getByRole("list", { name: ACTIVITY_TEXT.listLabel });
    fireEvent.keyDown(list, { key: "ArrowDown" });
    expect(document.activeElement?.getAttribute("data-usable")).toBe(PARK_USABLES[1]?.id);
    fireEvent.keyDown(list, { key: "End" });
    expect(document.activeElement?.getAttribute("data-usable")).toBe(
      PARK_USABLES[PARK_USABLES.length - 1]?.id,
    );
    fireEvent.keyDown(list, { key: "Home" });
    expect(document.activeElement?.getAttribute("data-usable")).toBe(PARK_USABLES[0]?.id);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(document.activeElement).toBe(toggle);
  });

  it("closes when the visitor clicks elsewhere", () => {
    readyInPark();
    const toggle = menu();
    if (!toggle) throw new Error("no menu");
    fireEvent.click(toggle);
    fireEvent.pointerDown(document.body);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("asks for the chosen thing, closes and keeps the focus on the button", () => {
    readyInPark();
    const toggle = menu();
    if (!toggle) throw new Error("no menu");
    fireEvent.click(toggle);
    const seesaw = PARK_USABLES.find((usable) => usable.id === "seesaw");
    if (!seesaw) throw new Error("no seesaw");
    fireEvent.click(screen.getByRole("button", { name: usableButtonLabel(seesaw) }));
    expect(useActivityStore.getState().request).toMatchObject({ kind: "use", usableId: "seesaw" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(document.activeElement).toBe(toggle);
  });
});

describe("activityAnnouncement", () => {
  const none = { active: null, completed: null };

  it("says what was taken, what was finished and that the character stood up", () => {
    expect(activityAnnouncement({ ...none, active: SEESAW_USE }, none)).toBe(
      "Tahterevalliye binildi.",
    );
    expect(activityAnnouncement(none, { ...none, active: SEESAW_USE })).toBe(STAND_UP_TEXT);
    const slid = { id: "slide", doneText: "Kaydıraktan kayıldı.", count: 1 };
    // The route ended: the active thing is gone and the finish is said, not the standing up.
    expect(
      activityAnnouncement({ active: null, completed: slid }, { ...none, active: SEESAW_USE }),
    ).toBe("Kaydıraktan kayıldı.");
    // Under reduced motion nothing was ever active: the finish alone is said.
    expect(activityAnnouncement({ active: null, completed: slid }, none)).toBe(
      "Kaydıraktan kayıldı.",
    );
    expect(
      activityAnnouncement({ active: null, completed: slid }, { active: null, completed: slid }),
    ).toBeNull();
  });
});

describe("ActivityStatus", () => {
  it("shows the Kalk button only while something is used, and stands the character up", () => {
    render(<ActivityStatus />);
    act(() => useSceneStore.getState().setStatus("ready"));
    expect(screen.queryByRole("button", { name: /^Kalk/ })).toBeNull();
    act(() => useActivityStore.getState().setActive(SEESAW_USE));
    const button = screen.getByRole("button", { name: ACTIVITY_TEXT.standUpLabel });
    expect(button.getAttribute("aria-label")?.startsWith(button.textContent ?? "-")).toBe(true);
    fireEvent.click(button);
    expect(useActivityStore.getState().request).toMatchObject({ kind: "stand" });
  });

  it("stands the character up on Escape, unless something else used the key", () => {
    render(<ActivityStatus />);
    act(() => {
      useSceneStore.getState().setStatus("ready");
      useActivityStore
        .getState()
        .setActive({ id: "slide", label: "Kaydırak", startText: "Kaydırağa çıkılıyor." });
    });
    const used = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
    used.preventDefault();
    act(() => void document.dispatchEvent(used));
    expect(useActivityStore.getState().request).toBeNull();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(useActivityStore.getState().request).toMatchObject({ kind: "stand" });
  });

  it("announces what the character does in a polite live region", () => {
    render(<ActivityStatus />);
    act(() => useSceneStore.getState().setStatus("ready"));
    const region = screen.getByTestId("activity-status");
    expect(region).toHaveAttribute("aria-live", "polite");
    act(() => useActivityStore.getState().setActive(SEESAW_USE));
    expect(region).toHaveTextContent("Tahterevalliye binildi.");
    act(() => useActivityStore.getState().setActive(null));
    expect(region).toHaveTextContent(STAND_UP_TEXT);
  });

  it('hands the keyboard from "Aletler" to "İn" when the character boards the boat', () => {
    render(<ActivityStatus />);
    act(() => {
      useSceneStore.getState().setStatus("ready");
      useActivityStore.getState().setDistrict("pier");
    });
    const toggle = screen.getByRole("button", { name: "Aletler" });
    act(() => toggle.focus());
    expect(toggle).toHaveFocus();
    // Driving: the district is none (the mooring lies outside the pier) and the ride begins.
    act(() => {
      useActivityStore.setState({
        districtId: null,
        active: {
          id: "boat",
          label: "Tekne",
          startText: VEHICLE_TEXT.boat.boarded,
          endText: VEHICLE_TEXT.boat.left,
          leave: { text: VEHICLE_TEXT.boat.leave, label: VEHICLE_TEXT.boat.leaveLabel },
        },
      });
    });
    expect(screen.queryByRole("button", { name: "Aletler" })).toBeNull();
    expect(screen.getByRole("button", { name: VEHICLE_TEXT.boat.leaveLabel })).toHaveFocus();
  });
});
