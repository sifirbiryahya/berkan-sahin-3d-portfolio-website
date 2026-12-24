import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PIER_BOAT } from "@/config/pier/boat";
import { NOTICE_SHOWN_MS, RIDE_BUTTON_TEXT, STAND_UP_TEXT, VEHICLE_TEXT } from "@/config/usables";
import { useActivityStore } from "@/store/activity";
import { useBarMenuStore } from "@/store/barMenu";
import { useSceneStore } from "@/store/scene";

import { ActivityStatus, activityAnnouncement } from "./ActivityStatus";

const seesaw = { id: "seesaw:1", label: "Tahterevalli", startText: "Tahterevalliye binildi." };
const bench = { id: "park-bench:swings", label: "Bank", startText: "Banka oturuldu." };
const none = { active: null, completed: null };
const LEAVE = { text: VEHICLE_TEXT.boat.leave, label: VEHICLE_TEXT.boat.leaveLabel };
const ride = (id: string, startText: string) => ({
  id,
  label: PIER_BOAT.label,
  startText,
  endText: VEHICLE_TEXT.boat.left,
  leave: LEAVE,
});
const boarded = ride(PIER_BOAT.id, VEHICLE_TEXT.boat.boarded);
const returning = ride(`${PIER_BOAT.id}:returning`, VEHICLE_TEXT.boat.returning);
const resumed = ride(`${PIER_BOAT.id}:resumed`, VEHICLE_TEXT.boat.resumed);

beforeEach(() => {
  useBarMenuStore.getState().reset();
  useActivityStore.getState().reset();
  useSceneStore.getState().reset();
});
afterEach(() => {
  useBarMenuStore.getState().reset();
  useActivityStore.getState().reset();
  useSceneStore.getState().reset();
});

describe("what the activity status says (docs/adr/0019, 12C)", () => {
  it("says a seat taken, also when the character goes straight from one seat to another", () => {
    expect(activityAnnouncement({ active: seesaw, completed: null }, none)).toBe(seesaw.startText);
    expect(
      activityAnnouncement({ active: bench, completed: null }, { active: seesaw, completed: null }),
    ).toBe(bench.startText);
    expect(
      activityAnnouncement(
        { active: seesaw, completed: null },
        { active: seesaw, completed: null },
      ),
    ).toBeNull();
  });

  it("says the end of a route rather than standing up when both change at once", () => {
    const slide = { id: "slide", label: "Kaydırak", startText: "Kaydırağa çıkılıyor." };
    const done = { id: "slide", doneText: "Kaydıraktan kayıldı.", count: 1 };
    expect(
      activityAnnouncement({ active: null, completed: done }, { active: slide, completed: null }),
    ).toBe(done.doneText);
    expect(activityAnnouncement(none, { active: seesaw, completed: null })).toBe(STAND_UP_TEXT);
  });

  it("tells the boat's ride from its way back and from the ride taken up again", () => {
    expect(activityAnnouncement({ active: boarded, completed: null }, none)).toBe(
      VEHICLE_TEXT.boat.boarded,
    );
    expect(
      activityAnnouncement(
        { active: returning, completed: null },
        { active: boarded, completed: null },
      ),
    ).toBe(VEHICLE_TEXT.boat.returning);
    // The way back broken off: not "Tekneye binildi." again.
    const taken = activityAnnouncement(
      { active: resumed, completed: null },
      { active: returning, completed: null },
    );
    expect(taken).toBe(VEHICLE_TEXT.boat.resumed);
    expect(taken).not.toBe(VEHICLE_TEXT.boat.boarded);
  });

  it('says the boat\'s own words when the ride ends, not "Kalkıldı."', () => {
    expect(activityAnnouncement(none, { active: boarded, completed: null })).toBe(
      VEHICLE_TEXT.boat.left,
    );
    expect(VEHICLE_TEXT.boat.left).not.toBe(STAND_UP_TEXT);
  });

  it("says a change of the motion setting while riding, each time it changes", () => {
    const wheel = { id: "wheel", label: "Dönme dolap", startText: "Dolaba binildi." };
    const stopped = { ...wheel, id: "wheel:motion1", startText: RIDE_BUTTON_TEXT.motionOn };
    const running = { ...wheel, id: "wheel:motion2", startText: RIDE_BUTTON_TEXT.motionOff };
    const said = (active: typeof wheel, previous: typeof wheel) =>
      activityAnnouncement({ active, completed: null }, { active: previous, completed: null });
    expect(said(stopped, wheel)).toBe("Hareketi azalt açıldı: alet durdu.");
    expect(said(running, stopped)).toBe("Hareketi azalt kapandı: alet yeniden çalışıyor.");
    expect(said(running, running)).toBeNull();
  });
});

describe("the stand-up button of the boat", () => {
  it('reads "İn" while driving, "Kalk" for a seat, and says "Tekneden inildi." when it ends', () => {
    render(<ActivityStatus />);
    act(() => useSceneStore.getState().setStatus("ready"));
    act(() => useActivityStore.getState().setActive(boarded));
    const leave = screen.getByRole("button", { name: VEHICLE_TEXT.boat.leaveLabel });
    expect(leave).toHaveTextContent(VEHICLE_TEXT.boat.leave);
    expect(screen.queryByRole("button", { name: /^Kalk/ })).toBeNull();
    expect(screen.getByTestId("activity-status")).toHaveTextContent(VEHICLE_TEXT.boat.boarded);

    act(() => useActivityStore.getState().setActive(null));
    expect(screen.getByTestId("activity-status")).toHaveTextContent("Tekneden inildi.");
    expect(screen.queryByRole("button", { name: VEHICLE_TEXT.boat.leaveLabel })).toBeNull();

    act(() => useActivityStore.getState().setActive(seesaw));
    expect(screen.getByRole("button", { name: /^Kalk/ })).toBeInTheDocument();
  });
});

describe("the floating group and the open district list", () => {
  const group = () => document.querySelector("[data-activity-group]");

  it('is invisible on a narrow screen while the "Bölgeler" list is open, and back when it closes', () => {
    render(<ActivityStatus />);
    act(() => useSceneStore.getState().setStatus("ready"));
    act(() => useActivityStore.getState().setActive(seesaw));
    expect(group()).not.toHaveClass("max-lg:invisible");

    act(() => useBarMenuStore.getState().setDistrictListOpen(true));
    expect(group()).toHaveClass("max-lg:invisible");
    // Still mounted: the stand-up button is not "gone", so no focus is handed on.
    expect(screen.getByRole("button", { name: /^Kalk/ })).toBeInTheDocument();

    act(() => useBarMenuStore.getState().setDistrictListOpen(false));
    expect(group()).not.toHaveClass("max-lg:invisible");
  });
});

describe("the name of the thing in use", () => {
  const name = () => document.querySelector("[data-activity-name]");

  it("stands above the button, in its language, outside the live region and the button's name", () => {
    render(<ActivityStatus />);
    act(() => useSceneStore.getState().setStatus("ready"));
    const press = {
      id: "bench-press",
      label: "Bench press",
      labelLang: "en",
      startText: "Bench press sehpasına yatıldı.",
    } as const;
    act(() => useActivityStore.getState().setActive(press));
    expect(name()).toHaveTextContent("Bench press");
    expect(name()).toHaveAttribute("lang", "en");
    expect(name()?.closest("[aria-live]")).toBeNull();
    expect(screen.getByRole("button", { name: /^Kalk/ })).not.toHaveTextContent("Bench press");
    expect(screen.getByTestId("activity-status")).toHaveTextContent(press.startText);

    act(() => useActivityStore.getState().setActive(seesaw));
    expect(name()).toHaveTextContent(seesaw.label);
    expect(name()).not.toHaveAttribute("lang");

    act(() => useActivityStore.getState().setActive(null));
    expect(name()).toBeNull();
  });
});

describe("a notice (why a thing cannot be used now)", () => {
  const shownNotice = () => document.querySelector("[data-activity-notice]");

  it("is said and shown, goes after a while, and comes back when it is given again", () => {
    vi.useFakeTimers();
    try {
      render(<ActivityStatus />);
      act(() => useSceneStore.getState().setStatus("ready"));
      expect(shownNotice()).toBeNull();
      act(() => useActivityStore.setState({ notice: { text: "Şimdi binilemiyor.", count: 1 } }));
      expect(screen.getByTestId("activity-status")).toHaveTextContent("Şimdi binilemiyor.");
      expect(shownNotice()).toHaveTextContent("Şimdi binilemiyor.");
      act(() => vi.advanceTimersByTime(NOTICE_SHOWN_MS));
      expect(shownNotice()).toBeNull();
      act(() => useActivityStore.setState({ notice: { text: "Şimdi binilemiyor.", count: 2 } }));
      expect(shownNotice()).toHaveTextContent("Şimdi binilemiyor.");
    } finally {
      vi.useRealTimers();
    }
  });

  it("goes as soon as what the character waited for begins, but not when it is given meanwhile", () => {
    render(<ActivityStatus />);
    act(() => useSceneStore.getState().setStatus("ready"));
    act(() => useActivityStore.setState({ notice: { text: "Araba geliyor.", count: 1 } }));
    act(() => useActivityStore.getState().setActive(seesaw));
    expect(shownNotice()).toBeNull();
    act(() => useActivityStore.setState({ notice: { text: "Şimdi binilemiyor.", count: 2 } }));
    expect(shownNotice()).toHaveTextContent("Şimdi binilemiyor.");
  });

  it("is not said again when the square comes back after a page (stage 18)", () => {
    useActivityStore.setState({ notice: { text: "Şimdi binilemiyor.", count: 1 } });
    render(<ActivityStatus />);
    act(() => useSceneStore.getState().setStatus("ready"));
    expect(shownNotice()).toBeNull();
    expect(screen.getByTestId("activity-status")).not.toHaveTextContent("Şimdi binilemiyor.");
  });
});
