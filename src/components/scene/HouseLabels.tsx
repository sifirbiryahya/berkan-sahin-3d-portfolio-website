"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import { HOUSE_ICONS } from "@/components/interior/navIcons";
import { INTERACTION_TEXT, houseLinkLabel } from "@/config/interaction";
import { HOUSES, type House } from "@/config/routes";
import { INTERACTION } from "@/config/interaction";
import { keepPlaqueOnScreen } from "@/lib/labelLayout";
import { useNavigationStore } from "@/store/navigation";
import { getLabelFrame, subscribeLabelFrame, type LabelFrame } from "@/store/labelScreen";
import { useSceneStore } from "@/store/scene";

import { useHouseLink } from "./useHouseLink";

/**
 * The name plaque above one house: icon and name on a dark glass pill, a real link that does the
 * same as the entry in the bar. Its place on screen is written straight into `style` by the
 * frame callback below, so React never re-renders for it.
 */
function HouseLabel({
  house,
  setRef,
}: {
  house: House;
  setRef: (element: HTMLAnchorElement | null) => void;
}) {
  const { highlighted, handlers } = useHouseLink(house.id);
  const Icon = HOUSE_ICONS[house.id];
  return (
    <li className="contents">
      <Link
        ref={setRef}
        href={house.href}
        aria-label={houseLinkLabel(house.label)}
        data-highlighted={highlighted}
        data-house-label={house.id}
        // Hidden until the scene has placed it: a label at (0, 0) would flash in the corner.
        style={{ visibility: "hidden" }}
        className="pointer-events-auto absolute top-0 left-0 flex min-h-11 items-center gap-2 rounded-lg border border-transparent glass-surface px-3 py-1.5 text-sm font-medium whitespace-nowrap text-foreground transition-[border-color,background-color] duration-(--duration-base) ease-out-soft after:absolute after:top-full after:left-1/2 after:-translate-x-1/2 after:border-x-[6px] after:border-t-[7px] after:border-x-transparent after:border-t-background/85 after:content-[''] hover:border-secondary data-[highlighted=true]:border-secondary data-[highlighted=true]:ring-2 data-[highlighted=true]:ring-secondary/60"
        {...handlers}
      >
        <Icon aria-hidden className="size-4 shrink-0 text-secondary" />
        <span>{house.label}</span>
      </Link>
    </li>
  );
}

/** Writes one frame of placements into the label elements (position and visibility only). */
function place(
  elements: Map<string, HTMLAnchorElement>,
  widths: Map<string, number>,
  frame: LabelFrame,
): void {
  const viewWidth = document.documentElement.clientWidth;
  for (const house of HOUSES) {
    const element = elements.get(house.id);
    if (!element) continue;
    const placement = frame[house.id];
    element.style.visibility = placement.visible ? "visible" : "hidden";
    if (placement.visible) {
      // Anchored at the bottom centre of the pill: it floats above the point, whole on screen.
      const x = keepPlaqueOnScreen(
        placement.x,
        widths.get(house.id) ?? 0,
        viewWidth,
        INTERACTION.labels.edgeMarginPx,
      );
      element.style.transform = `translate3d(${x}px, ${placement.y}px, 0) translate(-50%, -100%)`;
    }
  }
}

/**
 * The four plaques of the houses, floating above their roofs in the scene (docs/design/01). Only
 * while the 3D scene runs; without it the bar below is the way into the houses. They are links
 * in the page, not 3D objects, so they are crisp at any pixel ratio, selectable by keyboard and
 * announced by screen readers (docs/adr/0009).
 */
export function HouseLabels() {
  const ready = useSceneStore((state) => state.status === "ready");
  // The plaques give way to the door transition (the camera is at the door, they would only slide about).
  const covered = useNavigationStore(
    (state) => state.phase === "entering" || state.phase === "exiting",
  );
  const elements = useRef(new Map<string, HTMLAnchorElement>());
  const widths = useRef(new Map<string, number>());
  const shown = ready && !covered;

  useEffect(() => {
    if (!shown) return undefined;
    const current = elements.current;
    const sizes = widths.current;
    // A plaque's width only changes with its text or the font: measure it when it does, not per frame.
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver((entries) => {
            for (const entry of entries) {
              const id = entry.target.getAttribute("data-house-label");
              if (id !== null)
                sizes.set(id, entry.borderBoxSize[0]?.inlineSize ?? entry.contentRect.width);
            }
          });
    for (const element of current.values()) {
      sizes.set(element.dataset.houseLabel ?? "", element.offsetWidth);
      observer?.observe(element);
    }
    place(current, sizes, getLabelFrame());
    const stop = subscribeLabelFrame((frame) => place(current, sizes, frame));
    return () => {
      stop();
      observer?.disconnect();
    };
  }, [shown]);

  if (!shown) return null;
  return (
    <nav
      aria-label={INTERACTION_TEXT.labelsRegion}
      className="pointer-events-none fixed inset-0 z-(--z-raised)"
    >
      <ul>
        {HOUSES.map((house) => (
          <HouseLabel
            key={house.id}
            house={house}
            setRef={(element) => {
              if (element) elements.current.set(house.id, element);
              else elements.current.delete(house.id);
            }}
          />
        ))}
      </ul>
    </nav>
  );
}
