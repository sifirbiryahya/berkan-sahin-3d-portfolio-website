"use client";

import Link from "next/link";
import { useEffect, useId, useRef } from "react";

import { HOUSE_ICONS } from "@/components/interior/navIcons";
import { INTERACTION, INTERACTION_TEXT, houseLinkLabel } from "@/config/interaction";
import { HOUSES, type House } from "@/config/routes";
import { WORLD_HOUSES } from "@/config/world";
import {
  RECT_STRIDE,
  placePlaque,
  writeRect,
  type PlaqueSize,
  type PlaqueSpot,
} from "@/lib/labelLayout";
import { useBalloonGameStore } from "@/store/balloonGame";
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
        className="pointer-events-auto absolute top-0 left-0 flex min-h-11 touch-none items-center gap-2 rounded-lg border border-transparent glass-surface px-3 py-1.5 text-sm font-medium whitespace-nowrap text-foreground transition-[border-color,background-color] duration-(--duration-base) ease-out-soft after:absolute after:top-full after:left-1/2 after:-translate-x-1/2 after:border-x-[6px] after:border-t-[7px] after:border-x-transparent after:border-t-background/85 after:content-[''] hover:border-secondary focus-visible:shadow-[0_0_0_6px_var(--color-background)] data-[highlighted=true]:border-secondary data-[highlighted=true]:ring-2 data-[highlighted=true]:ring-secondary/60"
        {...handlers}
      >
        <Icon aria-hidden className="size-4 shrink-0 text-secondary" />
        <span>{house.label}</span>
      </Link>
    </li>
  );
}

/** The houses from west to east: the order the arrow keys walk through the plaques. */
const HOUSES_WEST_TO_EAST: readonly House[] = [...HOUSES].sort(
  (a, b) => WORLD_HOUSES[a.id].position.x - WORLD_HOUSES[b.id].position.x,
);

/** Where the focus goes for a key, or null when the key is not one of ours. */
export function nextLabelIndex(key: string, current: number, count: number): number | null {
  if (count === 0) return null;
  if (key === "ArrowRight") return Math.min(current + 1, count - 1);
  if (key === "ArrowLeft") return Math.max(current - 1, 0);
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}

const MAX_OBSTACLES = INTERACTION.labels.maxObstacles;
const OBSTACLE_SLOTS = MAX_OBSTACLES + HOUSES.length;
const AREA_SLOT = 0;

/** What the layout needs to know about the page, measured when it changes (not every frame). */
interface PageGeometry {
  /** The safe area for plaques: [left, top, right, bottom]. */
  area: Float64Array;
  /** Obstacles first, then the plaques placed so far this frame. */
  blockers: Float64Array;
  obstacles: number;
}

function createGeometry(): PageGeometry {
  return {
    area: new Float64Array(RECT_STRIDE),
    blockers: new Float64Array(OBSTACLE_SLOTS * RECT_STRIDE),
    obstacles: 0,
  };
}

/** Measures the safe area and the parts of the page that cover the scene. */
function measure(geometry: PageGeometry, safe: HTMLElement | null): void {
  const margin = INTERACTION.labels.edgeMarginPx;
  const rect = safe?.getBoundingClientRect();
  // Without layout (no safe-area box measured) the whole window counts.
  const hasBox = rect !== undefined && rect.width > 0 && rect.height > 0;
  writeRect(
    geometry.area,
    AREA_SLOT,
    (hasBox ? rect.left : 0) + margin,
    (hasBox ? rect.top : 0) + margin,
    (hasBox ? rect.right : document.documentElement.clientWidth) - margin,
    (hasBox ? rect.bottom : window.innerHeight) - margin,
  );
  let count = 0;
  for (const selector of INTERACTION.labels.obstacleSelectors) {
    for (const element of document.querySelectorAll(selector)) {
      if (count >= MAX_OBSTACLES) break;
      const box = element.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      writeRect(geometry.blockers, count, box.left, box.top, box.right, box.bottom);
      count += 1;
    }
  }
  geometry.obstacles = count;
}

// Reused every frame: nothing is created per frame but the style strings.
const size: PlaqueSize = { width: 0, height: 0, tail: INTERACTION.labels.tailPx };
const spot: PlaqueSpot = { x: 0, y: 0 };

/** Writes one frame of placements into the label elements (position and visibility only). */
function place(
  elements: Map<string, HTMLAnchorElement>,
  sizes: Map<string, { width: number; height: number }>,
  geometry: PageGeometry,
  frame: LabelFrame,
): void {
  let count = geometry.obstacles;
  for (const house of HOUSES) {
    const element = elements.get(house.id);
    if (!element) continue;
    const placement = frame[house.id];
    element.style.visibility = placement.visible ? "visible" : "hidden";
    if (!placement.visible) continue;
    const measured = sizes.get(house.id);
    size.width = measured?.width ?? 0;
    size.height = measured?.height ?? 0;
    placePlaque(
      placement.x,
      placement.y,
      size,
      geometry.area,
      geometry.blockers,
      count,
      INTERACTION.labels.gapPx,
      spot,
    );
    // The next plaque keeps clear of this one too (pointer included).
    writeRect(
      geometry.blockers,
      count,
      spot.x - size.width / 2,
      spot.y - size.height,
      spot.x + size.width / 2,
      spot.y + size.tail,
    );
    count += 1;
    // Anchored at the bottom centre of the pill: it floats above the point, whole on screen.
    element.style.transform = `translate3d(${spot.x}px, ${spot.y}px, 0) translate(-50%, -100%)`;
  }
}

/**
 * The four plaques of the houses, floating above their roofs in the scene (docs/design/01). Only
 * while the 3D scene runs; without it the bar below is the way into the houses. They are links
 * in the page, not 3D objects, so they are crisp at any pixel ratio, selectable by keyboard and
 * announced by screen readers (docs/adr/0009). They keep clear of the screen's edges, of each
 * other and of the heading, the gear and the bar (docs/adr/0012). Left/Right/Home/End move the
 * focus between them, west to east.
 */
export function HouseLabels() {
  const ready = useSceneStore((state) => state.status === "ready");
  // The plaques give way to the door transition (the camera is at the door, they would only slide about).
  const phase = useNavigationStore((state) => state.phase);
  // Nor do they hang over the balloons of the game at the stall.
  const atGame = useBalloonGameStore((state) => state.open);
  const covered = phase === "entering" || phase === "exiting" || atGame;
  const elements = useRef(new Map<string, HTMLAnchorElement>());
  const sizes = useRef(new Map<string, { width: number; height: number }>());
  const geometry = useRef<PageGeometry>(createGeometry());
  const safeArea = useRef<HTMLDivElement>(null);
  const region = useRef<HTMLElement>(null);
  const remeasureRef = useRef<(() => void) | null>(null);
  const keysId = useId();
  const shown = ready && !covered;

  useEffect(() => {
    if (!shown) return undefined;
    const current = elements.current;
    const measured = sizes.current;
    const page = geometry.current;
    // Declared below, once the observer exists.
    let remeasure = () => {};
    // A plaque's size only changes with its text or the font: measure it when it does, not per frame.
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver((entries) => {
            for (const entry of entries) {
              const id = entry.target.getAttribute("data-house-label");
              if (id === null) {
                // The safe area or something that covers the scene changed size.
                remeasure();
                continue;
              }
              const box = entry.borderBoxSize[0];
              measured.set(id, {
                width: box?.inlineSize ?? entry.contentRect.width,
                height: box?.blockSize ?? entry.contentRect.height,
              });
            }
          });
    // Covered boxes come and go (the Vazgeç button lives only as long as a walk): every measure looks
    // them up again, and a new one is watched for size changes from then on.
    const watched = new Set<Element>();
    const watchObstacles = () => {
      for (const selector of INTERACTION.labels.obstacleSelectors) {
        for (const box of document.querySelectorAll(selector)) {
          if (watched.has(box)) continue;
          watched.add(box);
          observer?.observe(box);
        }
      }
      for (const box of watched) {
        if (box.isConnected) continue;
        watched.delete(box);
        observer?.unobserve(box);
      }
    };
    remeasure = () => {
      watchObstacles();
      measure(page, safeArea.current);
    };
    remeasureRef.current = remeasure;
    for (const element of current.values()) {
      measured.set(element.dataset.houseLabel ?? "", {
        width: element.offsetWidth,
        height: element.offsetHeight,
      });
      observer?.observe(element);
    }
    // The covered parts and the safe area change with the window, the font and the keyboard.
    if (safeArea.current) observer?.observe(safeArea.current);
    const controller = new AbortController();
    window.addEventListener("resize", remeasure, { signal: controller.signal });
    window.addEventListener("orientationchange", remeasure, { signal: controller.signal });
    // Left/Right/Home/End move the focus between the plaques (a listener on the region, not a prop:
    // the region is a landmark, not a control).
    region.current?.addEventListener(
      "keydown",
      (event: KeyboardEvent) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const links = HOUSES_WEST_TO_EAST.map((house) => current.get(house.id));
        const at = links.findIndex((link) => link === document.activeElement);
        if (at === -1) return;
        const next = nextLabelIndex(event.key, at, links.length);
        if (next === null) return;
        event.preventDefault();
        links[next]?.focus();
      },
      { signal: controller.signal },
    );
    remeasure();
    place(current, measured, page, getLabelFrame());
    const stop = subscribeLabelFrame((frame) => place(current, measured, page, frame));
    return () => {
      stop();
      controller.abort();
      observer?.disconnect();
      remeasureRef.current = null;
    };
  }, [shown]);

  // The Vazgeç button appears with a walk and goes away with it: measure again when the phase changes.
  useEffect(() => {
    remeasureRef.current?.();
  }, [phase]);

  if (!shown) return null;
  return (
    <nav
      aria-label={INTERACTION_TEXT.labelsRegion}
      aria-describedby={keysId}
      ref={region}
      className="pointer-events-none fixed inset-0 z-(--z-raised)"
    >
      <p id={keysId} className="sr-only">
        {INTERACTION_TEXT.labelsKeys}
      </p>
      {/* The part of the screen the notch and the home indicator leave free: plaques stay inside. */}
      <div
        ref={safeArea}
        aria-hidden
        className="pointer-events-none absolute"
        style={{ inset: "var(--safe-top) var(--safe-right) var(--safe-bottom) var(--safe-left)" }}
      />
      <ul>
        {/* West to east, like the arrow keys and the picture: Tab follows what the eye sees. */}
        {HOUSES_WEST_TO_EAST.map((house) => (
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
