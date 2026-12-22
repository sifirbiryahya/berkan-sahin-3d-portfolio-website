import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { resetWebgl2Cache } from "@/lib/webgl";
import { holdPageInert } from "@/components/scene/pageInert";
import { MUSIC, MUSIC_TEXT } from "@/config/audio";
import { SETTINGS_STORAGE, SETTINGS_TEXT } from "@/config/settings";
import { PAGE_CONTENT_ID } from "@/config/site";
import { useMusicStore } from "@/store/music";
import { useSceneStore } from "@/store/scene";
import { resetSettingsStoreForTests, useSettingsStore } from "@/store/settings";

import { takeSettingsLinkFollowed } from "./followedLink";
import { SettingsButton } from "./SettingsButton";

let page: HTMLElement;

beforeEach(() => {
  window.localStorage.clear();
  resetSettingsStoreForTests();
  // The page the dialog makes inert, as in the layout.
  page = document.createElement("div");
  page.id = PAGE_CONTENT_ID;
  document.body.append(page);
});

afterEach(() => {
  page.remove();
  holdPageInert("settings", false);
  holdPageInert("loading", false);
  useSceneStore.getState().reset();
  window.localStorage.clear();
  resetSettingsStoreForTests();
  useMusicStore.setState({ unavailable: false, fixedVolume: false });
  vi.unstubAllGlobals();
});

function renderInPage() {
  // The gear lives in the page content, like on the real pages.
  return render(<SettingsButton />, { container: page.appendChild(document.createElement("div")) });
}

function gear() {
  return screen.getByRole("button", { name: "Ayarlar" });
}

describe("SettingsButton and SettingsPanel", () => {
  it("is a button that is not pressed and opens no dialog until it is used", () => {
    renderInPage();

    expect(gear()).toHaveAttribute("aria-pressed", "false");
    expect(gear()).toHaveAttribute("aria-haspopup", "dialog");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens an accessible, labelled and modal dialog", async () => {
    const user = userEvent.setup();
    renderInPage();

    await user.click(gear());

    const dialog = screen.getByRole("dialog", { name: "Ayarlar" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAccessibleDescription("Tercihleriniz yalnızca bu tarayıcıda saklanır.");
    expect(gear()).toHaveAttribute("aria-pressed", "true");
    // The page behind it is out of reach while it is open.
    expect(page.inert).toBe(true);
    expect(dialog).toHaveFocus();
  });

  it("lists the settings with the right semantics, the music among them", async () => {
    const user = userEvent.setup();
    renderInPage();

    await user.click(gear());

    const dialog = screen.getByRole("dialog");
    const quality = within(dialog).getByRole("group", { name: "Kalite" });
    expect(
      within(quality)
        .getAllByRole("radio")
        .map((radio) => radio.getAttribute("aria-label")),
    ).toEqual(["Otomatik", "Düşük", "Orta", "Yüksek"]);
    expect(within(quality).getByRole("radio", { name: "Otomatik" })).toBeChecked();

    const motion = within(dialog).getByRole("group", { name: "Hareketi azalt" });
    expect(within(motion).getAllByRole("radio")).toHaveLength(2);
    expect(within(motion).getByRole("radio", { name: "Sistem" })).toBeChecked();

    const simple = within(dialog).getByRole("switch", { name: "Basit mod" });
    expect(simple).not.toBeChecked();
    expect(simple).toHaveAccessibleDescription(/3D meydan yerine/);
    const hints = within(dialog).getByRole("switch", { name: "Kontrol ipuçları" });
    expect(hints).toBeChecked();
    const music = within(dialog).getByRole("switch", { name: MUSIC_TEXT.label });
    expect(music).toBeChecked();
    const volume = within(dialog).getByRole("slider", { name: MUSIC_TEXT.volume });
    expect(volume).toHaveValue(String(MUSIC.defaultVolume));
    expect(volume).toHaveAttribute("aria-valuetext", MUSIC_TEXT.volumeText(MUSIC.defaultVolume));
  });

  it("turns the music off and sets its volume, the slider resting while the music is off", async () => {
    const user = userEvent.setup();
    renderInPage();
    await user.click(gear());
    const dialog = screen.getByRole("dialog");
    const volume = within(dialog).getByRole("slider", { name: MUSIC_TEXT.volume });

    // jsdom does not move a range input with the arrow keys; the browser does (e2e).
    fireEvent.change(volume, { target: { value: "65" } });
    expect(useSettingsStore.getState().musicVolume).toBe(65);
    expect(volume).toHaveAttribute("aria-valuetext", MUSIC_TEXT.volumeText(65));

    await user.click(within(dialog).getByRole("switch", { name: MUSIC_TEXT.label }));
    expect(useSettingsStore.getState().music).toBe(false);
    expect(volume).toBeDisabled();
  });

  it("offers no music controls where the music cannot play, and no slider where the device sets the volume", async () => {
    const user = userEvent.setup();
    useMusicStore.setState({ unavailable: true, fixedVolume: false });
    renderInPage();
    expect(screen.queryByRole("button", { name: MUSIC_TEXT.mute })).not.toBeInTheDocument();
    await user.click(gear());
    expect(screen.queryByRole("switch", { name: MUSIC_TEXT.label })).not.toBeInTheDocument();
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();

    act(() => useMusicStore.setState({ unavailable: false, fixedVolume: true }));
    expect(screen.getByRole("switch", { name: MUSIC_TEXT.label })).toBeInTheDocument();
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
    expect(screen.getByText(MUSIC_TEXT.fixedVolume)).toBeInTheDocument();
  });

  it("has a quick music switch beside the gear, named by what a press does", async () => {
    const user = userEvent.setup();
    renderInPage();

    await user.click(screen.getByRole("button", { name: MUSIC_TEXT.mute }));
    expect(useSettingsStore.getState().music).toBe(false);

    await user.click(screen.getByRole("button", { name: MUSIC_TEXT.unmute }));
    expect(useSettingsStore.getState().music).toBe(true);
  });

  it("changes the store (and so the saved settings) with the controls", async () => {
    const user = userEvent.setup();
    renderInPage();
    await user.click(gear());
    const dialog = screen.getByRole("dialog");

    await user.click(within(dialog).getByRole("radio", { name: "Yüksek" }));
    await user.click(within(dialog).getByRole("radio", { name: "Açık" }));
    await user.click(within(dialog).getByRole("switch", { name: "Kontrol ipuçları" }));
    await user.click(within(dialog).getByRole("switch", { name: "Basit mod" }));

    expect(useSettingsStore.getState()).toMatchObject({
      quality: "high",
      motion: "reduce",
      hints: false,
      mode: "simple",
    });
    expect(within(dialog).getByRole("radio", { name: "Yüksek" })).toBeChecked();
    expect(within(dialog).getByRole("switch", { name: "Basit mod" })).toBeChecked();
    expect(window.localStorage.getItem(SETTINGS_STORAGE.key)).toContain('"quality":"high"');
  });

  it("turning simple mode off goes back to auto", async () => {
    const user = userEvent.setup();
    useSettingsStore.getState().setMode("simple");
    renderInPage();
    await user.click(gear());

    await user.click(screen.getByRole("switch", { name: "Basit mod" }));

    expect(useSettingsStore.getState().mode).toBe("auto");
  });

  it("shows simple mode as on when the device started it, and off means 3D on purpose", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("navigator", { ...navigator, deviceMemory: 1 });
    // jsdom has no WebGL2: pretend it exists so only the device decides.
    const canvas = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue({ getExtension: () => null } as never);
    resetWebgl2Cache();
    try {
      renderInPage();
      await user.click(gear());
      const simple = screen.getByRole("switch", { name: "Basit mod" });
      expect(simple).toBeChecked();

      await user.click(simple);

      expect(useSettingsStore.getState().mode).toBe("3d");
    } finally {
      canvas.mockRestore();
      resetWebgl2Cache();
    }
  });

  it("closes with Escape and gives the focus back to the gear", async () => {
    const user = userEvent.setup();
    renderInPage();
    await user.click(gear());

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(gear()).toHaveFocus();
    expect(gear()).toHaveAttribute("aria-pressed", "false");
    expect(page.inert).toBe(false);
  });

  it("does not let Escape reach other Escape listeners (it must not cancel a walk)", async () => {
    const user = userEvent.setup();
    const other = vi.fn();
    document.addEventListener("keydown", other);
    try {
      renderInPage();
      await user.click(gear());

      await user.keyboard("{Escape}");

      expect(other).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener("keydown", other);
    }
  });

  it("rests the 3D scene while it is open and wakes it when it closes", async () => {
    const user = userEvent.setup();
    renderInPage();
    expect(useSceneStore.getState().paused).toBe(false);

    await user.click(gear());
    expect(useSceneStore.getState().paused).toBe(true);

    await user.keyboard("{Escape}");
    expect(useSceneStore.getState().paused).toBe(false);
  });

  it("gets the focus back to the gear once the loading screen lets the page go", async () => {
    const user = userEvent.setup();
    renderInPage();
    await user.click(gear());
    // Simple mode was just switched off: the scene loads and its screen holds the page.
    holdPageInert("loading", true);
    // jsdom does not keep the focus off an inert page: the focus call does nothing, as it would there.
    const button = gear();
    const realFocus = button.focus.bind(button);
    button.focus = () => undefined;

    await user.keyboard("{Escape}");
    expect(button).not.toHaveFocus();

    button.focus = realFocus;
    holdPageInert("loading", false);
    expect(button).toHaveFocus();
  });

  it("closes with the Kapat button and returns the focus", async () => {
    const user = userEvent.setup();
    renderInPage();
    await user.click(gear());

    await user.click(screen.getByRole("button", { name: "Kapat" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(gear()).toHaveFocus();
  });

  it("closes on a press outside the panel (the backdrop)", async () => {
    const user = userEvent.setup();
    renderInPage();
    await user.click(gear());
    const backdrop = screen.getByRole("dialog").parentElement;
    if (!backdrop) throw new Error("backdrop missing");

    await user.click(backdrop);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(gear()).toHaveFocus();
  });

  it("stays open when pressing inside the panel", async () => {
    const user = userEvent.setup();
    renderInPage();
    await user.click(gear());

    await user.click(screen.getByText("Kalite"));

    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("links the 3D model credits page, and closes when it is followed", async () => {
    const user = userEvent.setup();
    renderInPage();
    await user.click(gear());
    const link = within(screen.getByRole("dialog")).getByRole("link", {
      name: SETTINGS_TEXT.creditsLink,
    });
    expect(link).toHaveAttribute("href", "/kaynaklar");

    fireEvent.click(link);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    // The page that opens focuses its content (the gear, which has the focus now, goes away).
    expect(takeSettingsLinkFollowed()).toBe(true);

    // Opened in another tab, this page stays: nothing to move.
    await user.click(gear());
    fireEvent.click(screen.getByRole("link", { name: SETTINGS_TEXT.creditsLink }), {
      ctrlKey: true,
    });
    expect(takeSettingsLinkFollowed()).toBe(false);
  });

  it("keeps Tab inside the dialog, in both directions", async () => {
    const user = userEvent.setup();
    renderInPage();
    await user.click(gear());
    const dialog = screen.getByRole("dialog");
    const close = within(dialog).getByRole("button", { name: "Kapat" });
    // The last stop is the link to the 3D model credits, under the settings.
    const last = within(dialog).getByRole("link", { name: SETTINGS_TEXT.creditsLink });

    await user.tab();
    expect(close).toHaveFocus();

    // Back from the first element wraps to the last one.
    await user.tab({ shift: true });
    expect(last).toHaveFocus();

    // Forward from the last element wraps to the first one.
    await user.tab();
    expect(close).toHaveFocus();

    // Every stop in between is inside the dialog.
    for (let step = 0; step < 12; step += 1) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
  });

  it("visits one radio of a group per Tab (the checked one), like a native group", async () => {
    const user = userEvent.setup();
    renderInPage();
    await user.click(gear());
    const dialog = screen.getByRole("dialog");

    await user.tab();
    await user.tab();

    const quality = within(dialog).getByRole("group", { name: "Kalite" });
    expect(within(quality).getByRole("radio", { name: "Otomatik" })).toHaveFocus();
    await user.tab();
    expect(within(dialog).getByRole("radio", { name: "Sistem" })).toHaveFocus();
  });

  it("frees the page again when it is unmounted while open", async () => {
    const user = userEvent.setup();
    const { unmount } = renderInPage();
    await user.click(gear());
    expect(page.inert).toBe(true);

    unmount();

    expect(page.inert).toBe(false);
  });
});
