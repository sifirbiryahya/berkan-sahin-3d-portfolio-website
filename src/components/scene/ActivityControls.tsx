"use client";

import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { Gamepad2 } from "@/components/ui/icons";
import { MAIN_CONTENT_ID } from "@/config/site";
import {
  ACTIVITY_TEXT,
  DISTRICT_USABLES,
  STAND_UP_ATTRIBUTE,
  usableButtonLabel,
} from "@/config/usables";
import { useActivityStore } from "@/store/activity";
import { useSceneStore } from "@/store/scene";

import { nextDistrictIndex } from "./DistrictMenu";
import { usableIcon } from "./usableIcons";
import { useFocusHandOff } from "./useFocusHandOff";

const OPTION_CLASS =
  "flex min-h-11 w-full items-center gap-2 rounded-lg border border-transparent px-3 py-2 text-left text-sm text-foreground transition-[background-color,border-color] duration-(--duration-base) ease-out-soft hover:border-border-strong hover:bg-secondary/10";

/** The attribute that marks the menu's button (the stand-up button hands the focus to it). */
export const ACTIVITY_MENU_ATTRIBUTE = "data-activity-menu";

/**
 * "Aletler" (docs/adr/0019, 12C): while the character is in a district that has things to use (the
 * park), a button above the bar's right end (beside "Kalk", not in the bar: a seventh entry would not
 * fit a phone's bar) opens a list of them; choosing one walks the
 * character there and starts it, exactly as a click on it would. The same disclosure as the
 * districts list: ordinary buttons Tab reaches, the arrows (and Home/End) move between them, Escape,
 * a click elsewhere or Tab out of it closes it (after Escape the focus goes back to the button).
 * The names start with the visible name (WCAG 2.5.3).
 */
/**
 * Where the keyboard goes when "Aletler" goes away while it has the focus: to the stand-up button
 * when the character has just started something (choosing the boat drives off: the pier's bounds
 * are left and the menu goes), otherwise to the page.
 */
function standUpOrMain(): HTMLElement | null {
  return (
    document.querySelector<HTMLElement>(`[${STAND_UP_ATTRIBUTE}] button`) ??
    document.getElementById(MAIN_CONTENT_ID)
  );
}

export function ActivityMenu() {
  const walks = useSceneStore((state) => state.status === "ready");
  const districtId = useActivityStore((state) => state.districtId);
  const usables = (districtId === null ? undefined : DISTRICT_USABLES[districtId]) ?? [];
  const [open, setOpen] = useState(false);
  const listId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const item = useRef<HTMLDivElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const list = useRef<HTMLUListElement>(null);
  const available = walks && usables.length > 0;
  const shown = open && available;
  const count = usables.length;
  // Gone while it had the focus (the character walked out of the park, or boarded the boat): the
  // focus goes to the stand-up button if there is one, else to the page.
  useFocusHandOff(available, item, standUpOrMain);

  useEffect(() => {
    if (!shown) return undefined;
    buttons.current[0]?.focus();
    const controller = new AbortController();
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && item.current?.contains(event.target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      toggle.current?.focus();
    };
    const onListKeyDown = (event: KeyboardEvent) => {
      const at = buttons.current.findIndex((button) => button === document.activeElement);
      if (at === -1) return;
      const next = nextDistrictIndex(event.key, at, count);
      if (next === null) return;
      event.preventDefault();
      buttons.current[next]?.focus();
    };
    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget;
      if (next instanceof Node && item.current?.contains(next)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, { signal: controller.signal });
    item.current?.addEventListener("focusout", onFocusOut, { signal: controller.signal });
    // In the capture phase: the walk status and the stand-up button also listen for Escape, and the
    // Escape that closes the list must not also stop the walk or stand the character up.
    document.addEventListener("keydown", onKeyDown, { capture: true, signal: controller.signal });
    list.current?.addEventListener("keydown", onListKeyDown, { signal: controller.signal });
    return () => controller.abort();
  }, [shown, count]);

  // The scene stopped: the list is closed for when it comes back.
  useEffect(
    () =>
      useSceneStore.subscribe((state) => {
        if (state.status !== "ready") setOpen(false);
      }),
    [],
  );

  if (!available) return null;

  return (
    // Not positioned itself: the list is placed against the whole floating group (with "Kalk").
    <div ref={item}>
      <GlassPanel padding="none" className="p-1">
        <Button
          ref={toggle}
          variant="secondary"
          size="md"
          aria-expanded={shown}
          aria-controls={listId}
          {...{ [ACTIVITY_MENU_ATTRIBUTE]: "" }}
          leadingIcon={<Gamepad2 aria-hidden className="size-4" />}
          onClick={() => setOpen((value) => !value)}
        >
          {ACTIVITY_TEXT.menuLabel}
        </Button>
      </GlassPanel>
      <GlassPanel
        padding="none"
        hidden={!shown}
        className="absolute right-0 bottom-full mb-2 max-h-[calc(100svh-12rem)] max-w-[calc(100vw-1.5rem)] min-w-52 overflow-y-auto p-1.5"
      >
        <ul ref={list} id={listId} aria-label={ACTIVITY_TEXT.listLabel}>
          {usables.map((usable, index) => {
            const Icon = usableIcon(usable.id);
            return (
              <li key={usable.id}>
                <button
                  ref={(element) => {
                    buttons.current[index] = element;
                  }}
                  type="button"
                  aria-label={usableButtonLabel(usable)}
                  data-usable={usable.id}
                  className={OPTION_CLASS}
                  onClick={() => {
                    useActivityStore.getState().requestUse(usable.id);
                    setOpen(false);
                    toggle.current?.focus();
                  }}
                >
                  <Icon aria-hidden className="size-4 shrink-0 text-secondary" />
                  <span lang={usable.labelLang}>{usable.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </GlassPanel>
    </div>
  );
}
