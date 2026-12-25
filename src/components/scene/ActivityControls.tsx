"use client";

import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { ChevronDown, Gamepad2, type LucideIcon } from "@/components/ui/icons";
import { MAIN_CONTENT_ID } from "@/config/site";
import {
  ACTIVITY_TEXT,
  DISTRICT_USABLES,
  STAND_UP_ATTRIBUTE,
  groupUsables,
  type Usable,
} from "@/config/usables";
import { useActivityStore, type ActivityState } from "@/store/activity";
import { useSceneStore } from "@/store/scene";

import { nextDistrictIndex } from "./DistrictMenu";
import { usableIcon } from "./usableIcons";
import { useFocusHandOff } from "./useFocusHandOff";
import { useMoreBelow } from "./useMoreBelow";

const OPTION_CLASS =
  "flex min-h-11 w-full items-center gap-2 rounded-lg border border-transparent px-3 py-2 text-left text-sm text-foreground transition-[background-color,border-color] duration-(--duration-base) ease-out-soft hover:border-border-strong hover:bg-secondary/10";

/**
 * The list's panel: it scrolls when it does not fit, and ends below the sound and settings buttons.
 * On a very low window (a phone on its side, a large zoom) there is no room for both: there it may
 * cover them while it is open, but never leave the screen. The name above "Kalk" makes the group the
 * list hangs from taller (`--activity-name-height`, set by the group). The scroll padding
 * keeps a focused entry clear of the fade (which a very low window has no room for).
 */
const LIST_PANEL_CLASS =
  "absolute right-0 bottom-full mb-2 max-h-[calc(100svh-16rem-var(--activity-name-height,0rem))] max-w-[calc(100vw-1.5rem)] min-w-[min(13rem,calc(100vw-1.5rem))] scroll-pb-10 overflow-y-auto p-1.5 [scrollbar-color:var(--color-border-strong)_transparent] [scrollbar-width:thin] [@media(max-height:30rem)]:scroll-pb-1.5 [@media(max-height:30rem)]:max-h-[calc(100svh-11rem-var(--activity-name-height,0rem))]";

/** The attribute that marks the menu's button (the stand-up button hands the focus to it). */
export const ACTIVITY_MENU_ATTRIBUTE = "data-activity-menu";

/** Is the district the character stands in still being built? */
export function districtPending({ districtId, pendingDistricts }: ActivityState): boolean {
  return districtId !== null && pendingDistricts.includes(districtId);
}

/** Where the keyboard goes when the controls of an activity go away: "Aletler", or the page. */
export function activityMenuOrPage(): HTMLElement | null {
  return (
    document.querySelector<HTMLElement>(`[${ACTIVITY_MENU_ATTRIBUTE}]`) ??
    document.getElementById(MAIN_CONTENT_ID)
  );
}

/** An entry of the list: its icon, its name (marked when English) and, for screen readers, what happens. */
function UsableOption({
  usable,
  icon: Icon,
  buttonRef,
  onChoose,
}: {
  usable: Usable;
  icon: LucideIcon;
  buttonRef: (element: HTMLButtonElement | null) => void;
  onChoose: () => void;
}) {
  return (
    <li>
      <button
        ref={buttonRef}
        type="button"
        data-usable={usable.id}
        className={OPTION_CLASS}
        onClick={onChoose}
      >
        <Icon aria-hidden className="size-4 shrink-0 text-secondary" />
        <span>
          <span lang={usable.labelLang}>{usable.label}</span>
          <span className="sr-only">: {usable.hint}</span>
        </span>
      </button>
    </li>
  );
}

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
  const panel = useRef<HTMLDivElement>(null);
  // Not before the district stands: its things would be used on an empty lawn.
  const built = !useActivityStore(districtPending);
  const available = walks && built && usables.length > 0;
  const shown = open && available;
  const count = usables.length;
  const moreBelow = useMoreBelow(panel, shown);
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
      <GlassPanel padding="none" className="p-1 low-screen:p-0.5">
        <Button
          ref={toggle}
          variant="secondary"
          size="md"
          aria-expanded={shown}
          aria-controls={listId}
          {...{ [ACTIVITY_MENU_ATTRIBUTE]: "" }}
          leadingIcon={<Gamepad2 aria-hidden className="size-4" />}
          className="icon-buttons:px-3 low-screen:min-h-8"
          onClick={() => setOpen((value) => !value)}
        >
          <span className="icon-buttons:sr-only">{ACTIVITY_TEXT.menuLabel}</span>
        </Button>
      </GlassPanel>
      <GlassPanel ref={panel} padding="none" hidden={!shown} className={LIST_PANEL_CLASS}>
        <ul ref={list} id={listId} aria-label={ACTIVITY_TEXT.listLabel}>
          {groupUsables(usables).map(({ heading, from, usables: entries }) => {
            const options = entries.map((usable, offset) => (
              <UsableOption
                key={usable.id}
                usable={usable}
                icon={usableIcon(usable.id)}
                buttonRef={(element) => {
                  buttons.current[from + offset] = element;
                }}
                onChoose={() => {
                  useActivityStore.getState().requestUse(usable.id);
                  setOpen(false);
                  toggle.current?.focus();
                }}
              />
            ));
            if (heading === undefined) return options;
            const headingId = `${listId}-${from}`;
            return (
              <li key={headingId}>
                <span
                  id={headingId}
                  className="block px-3 pt-2 pb-1 text-xs font-semibold text-foreground-muted"
                >
                  {heading}
                </span>
                <ul aria-labelledby={headingId}>{options}</ul>
              </li>
            );
          })}
        </ul>
        {moreBelow && (
          <div
            aria-hidden
            data-more-below
            className="pointer-events-none sticky -bottom-1.5 -mt-10 flex h-10 items-end justify-center bg-linear-to-t from-background to-transparent [@media(max-height:30rem)]:hidden"
          >
            <ChevronDown className="size-5 text-secondary" />
          </div>
        )}
      </GlassPanel>
    </div>
  );
}
