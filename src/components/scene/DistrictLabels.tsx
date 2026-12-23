"use client";

import { useEffect, useRef } from "react";

import { OPEN_DISTRICTS, type DistrictId } from "@/config/districts";
import { DISTRICT_TEXT, INTERACTION, districtLinkLabel } from "@/config/interaction";
import { useBalloonGameStore } from "@/store/balloonGame";
import {
  getDistrictLabelFrame,
  subscribeDistrictLabelFrame,
  type DistrictLabelFrame,
} from "@/store/labelScreen";
import { useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";

import { DISTRICT_ICONS } from "./districtIcons";
import { goToDistrict } from "./goToDistrict";

const LABEL_CLASS =
  "pointer-events-auto absolute top-0 left-0 flex min-h-11 touch-none items-center gap-2 rounded-lg border border-transparent glass-surface px-3 py-1.5 text-sm font-medium whitespace-nowrap text-foreground transition-[border-color,background-color] duration-(--duration-base) ease-out-soft hover:border-secondary focus-visible:shadow-[0_0_0_6px_var(--color-background)]";

const HALF = 1 / 2;

/**
 * Keeps a label's centre far enough from the screen's left and right edges for the whole label to
 * show (its gate may be near the edge).
 */
export function clampLabelX(x: number, width: number, screenWidth: number, margin: number): number {
  const min = margin + width * HALF;
  const max = screenWidth - margin - width * HALF;
  return min > max ? screenWidth * HALF : Math.min(Math.max(x, min), max);
}

/** Writes one frame of placements into the label elements (position and visibility only). */
function place(
  elements: Map<DistrictId, HTMLButtonElement>,
  widths: Map<DistrictId, number>,
  frame: DistrictLabelFrame,
): void {
  for (const [id, element] of elements) {
    const placement = frame[id];
    // A focused label stays where it was last seen: hiding it would drop the focus to the page.
    const focused = element === document.activeElement;
    const visible = placement?.visible === true || focused;
    // Hidden labels leave the tab order too (visibility, not opacity).
    element.style.visibility = visible ? "visible" : "hidden";
    if (!placement?.visible) continue;
    // The text never changes: its width is measured once (not every frame).
    let width = widths.get(id) ?? 0;
    if (width === 0) {
      width = element.offsetWidth;
      widths.set(id, width);
    }
    const x = clampLabelX(
      placement.x,
      width,
      document.documentElement.clientWidth,
      INTERACTION.labels.edgeMarginPx,
    );
    // Anchored at the bottom centre: the label floats above the gate.
    element.style.transform = `translate3d(${x}px, ${placement.y}px, 0) translate(-50%, -100%)`;
  }
}

/**
 * The name of each open district floating over its gate in the scene (docs/adr/0019), like the
 * house plaques: buttons in the page, crisp and reachable by keyboard and screen readers. A click
 * walks the character into the district. A label shows only while its gate is in view and not
 * too far away (`LabelProjector` decides); the bar's "Bölgeler" list is always there besides.
 */
export function DistrictLabels() {
  const ready = useSceneStore((state) => state.status === "ready");
  const phase = useNavigationStore((state) => state.phase);
  const atGame = useBalloonGameStore((state) => state.open);
  const covered = phase === "entering" || phase === "exiting" || atGame;
  const shown = ready && !covered;
  const elements = useRef(new Map<DistrictId, HTMLButtonElement>());
  const widths = useRef(new Map<DistrictId, number>());

  useEffect(() => {
    if (!shown) return undefined;
    const current = elements.current;
    const measured = widths.current;
    // A font that loads late changes the widths: measure again.
    measured.clear();
    place(current, measured, getDistrictLabelFrame());
    return subscribeDistrictLabelFrame((frame) => place(current, measured, frame));
  }, [shown]);

  if (!shown || OPEN_DISTRICTS.length === 0) return null;

  return (
    // A plain container, not a landmark: most of the time every label is hidden.
    <div className="pointer-events-none fixed inset-0 z-(--z-raised) overflow-hidden">
      <ul aria-label={DISTRICT_TEXT.labelsRegion} className="contents">
        {OPEN_DISTRICTS.map((district) => {
          const Icon = DISTRICT_ICONS[district.id];
          return (
            <li key={district.id} className="contents">
              <button
                ref={(element) => {
                  if (element) elements.current.set(district.id, element);
                  else elements.current.delete(district.id);
                }}
                type="button"
                aria-label={districtLinkLabel(district.label)}
                data-district-label={district.id}
                // Hidden until the scene has placed it: a label at (0, 0) would flash in the corner.
                style={{ visibility: "hidden" }}
                className={LABEL_CLASS}
                onClick={() => goToDistrict(district.id)}
              >
                <Icon aria-hidden className="size-4 shrink-0 text-secondary" />
                <span>{district.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
