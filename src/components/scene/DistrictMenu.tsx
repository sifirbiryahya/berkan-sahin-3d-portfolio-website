"use client";

import { useEffect, useId, useRef, useState } from "react";

import { GlassPanel } from "@/components/ui/GlassPanel";
import { Signpost } from "@/components/ui/icons";
import { OPEN_DISTRICTS } from "@/config/districts";
import { DISTRICT_TEXT, districtLinkLabel } from "@/config/interaction";
import { useBarMenuStore } from "@/store/barMenu";
import { useSceneStore } from "@/store/scene";

import { DISTRICT_ICONS } from "./districtIcons";
import { goToDistrict } from "./goToDistrict";
import { BAR_ITEM_CLASS } from "./squareMenuStyle";

/** Where the focus goes in the list for a key, or null when the key is not one of ours. */
export function nextDistrictIndex(key: string, current: number, count: number): number | null {
  if (count === 0) return null;
  if (key === "ArrowDown") return (current + 1) % count;
  if (key === "ArrowUp") return (current - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}

const OPTION_CLASS =
  "flex min-h-11 w-full items-center gap-2 rounded-lg border border-transparent px-3 py-2 text-left text-sm text-foreground transition-[background-color,border-color] duration-(--duration-base) ease-out-soft hover:border-border-strong hover:bg-secondary/10";

/**
 * "Bölgeler" in the square's bar (docs/adr/0019): a button that opens a list of the open districts
 * above the bar; choosing one walks the character into it. A disclosure, not an ARIA menu: the
 * list holds ordinary buttons that Tab reaches, the arrows (and Home/End) move between them as a
 * convenience, Escape, a click elsewhere or Tab out of it closes it (after Escape the focus goes back
 * to the button). Only
 * while the 3D scene runs: without it there are no districts to walk to.
 */
export function DistrictMenu() {
  const walks = useSceneStore((state) => state.status === "ready");
  const [open, setOpen] = useState(false);
  const listId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const item = useRef<HTMLLIElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const list = useRef<HTMLUListElement>(null);
  const shown = open && walks;

  // Tell the floating "Aletler" group whether the list is up (it would sit under it on a phone).
  useEffect(() => {
    useBarMenuStore.getState().setDistrictListOpen(shown);
    return () => useBarMenuStore.getState().setDistrictListOpen(false);
  }, [shown]);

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
    // The arrows, Home and End move the focus between the list's buttons (a listener on the list,
    // not a prop: the list is not a control itself).
    const onListKeyDown = (event: KeyboardEvent) => {
      const at = buttons.current.findIndex((button) => button === document.activeElement);
      if (at === -1) return;
      const next = nextDistrictIndex(event.key, at, OPEN_DISTRICTS.length);
      if (next === null) return;
      event.preventDefault();
      buttons.current[next]?.focus();
    };
    // Tab out of the list (or the button) closes it too.
    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget;
      if (next instanceof Node && item.current?.contains(next)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, { signal: controller.signal });
    item.current?.addEventListener("focusout", onFocusOut, { signal: controller.signal });
    // In the capture phase: the walk status also listens for Escape (it stops a walk), and the
    // Escape that closes the list must not stop the walk too.
    document.addEventListener("keydown", onKeyDown, { capture: true, signal: controller.signal });
    list.current?.addEventListener("keydown", onListKeyDown, { signal: controller.signal });
    return () => controller.abort();
  }, [shown]);

  // The scene stopped: the list is closed for when it comes back.
  useEffect(
    () =>
      useSceneStore.subscribe((state) => {
        if (state.status !== "ready") setOpen(false);
      }),
    [],
  );

  if (!walks || OPEN_DISTRICTS.length === 0) return null;

  return (
    // In a narrow bar (six entries in little room) this one shows its icon only.
    <li
      ref={item}
      className="relative flex min-w-0 flex-1 bar-small:w-12 bar-small:flex-none bar-icons:w-auto bar-icons:flex-1"
    >
      <button
        ref={toggle}
        type="button"
        aria-expanded={shown}
        aria-controls={listId}
        data-district-menu
        className={`${BAR_ITEM_CLASS} aria-expanded:border-border-strong aria-expanded:bg-secondary/10`}
        onClick={() => setOpen((value) => !value)}
      >
        <Signpost aria-hidden className="size-5 shrink-0 text-secondary" />
        <span className="bar-small:sr-only bar-icons:sr-only">{DISTRICT_TEXT.menuLabel}</span>
      </button>
      <GlassPanel
        padding="none"
        hidden={!shown}
        // In a low window (400% zoom, large text) it scrolls instead of running off the screen.
        className="absolute right-0 bottom-full mb-2 max-h-[calc(100svh-7rem)] min-w-44 overflow-y-auto p-1.5"
      >
        <ul ref={list} id={listId} aria-label={DISTRICT_TEXT.listLabel}>
          {OPEN_DISTRICTS.map((district, index) => {
            const Icon = DISTRICT_ICONS[district.id];
            return (
              <li key={district.id}>
                <button
                  ref={(element) => {
                    buttons.current[index] = element;
                  }}
                  type="button"
                  aria-label={districtLinkLabel(district.label)}
                  data-district={district.id}
                  className={OPTION_CLASS}
                  onClick={() => {
                    goToDistrict(district.id);
                    setOpen(false);
                    toggle.current?.focus();
                  }}
                >
                  <Icon aria-hidden className="size-4 shrink-0 text-secondary" />
                  <span>{district.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </GlassPanel>
    </li>
  );
}
