"use client";

import {
  cloneElement,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";

import { TOOLTIP_CLOSE_DELAY_MS, TOOLTIP_HOVER_DELAY_MS } from "@/config/ui";
import { cx } from "@/lib/cx";

type TooltipSide = "top" | "bottom" | "left" | "right";

/** The padding on the near edge is a hover bridge: the pointer can cross it without closing. */
const SIDE_STYLES: Record<TooltipSide, string> = {
  top: "bottom-full pb-2",
  bottom: "top-full pt-2",
  left: "right-full top-1/2 -translate-y-1/2 pr-2",
  right: "left-full top-1/2 -translate-y-1/2 pl-2",
};

type TooltipAlign = "center" | "start";

/** Horizontal alignment for top/bottom tooltips; `start` avoids clipping at the left edge. */
const ALIGN_STYLES: Record<TooltipAlign, string> = {
  center: "left-1/2 -translate-x-1/2",
  start: "left-0",
};

interface DescribedChildProps {
  "aria-describedby"?: string | undefined;
}

export interface TooltipProps {
  /** Short supplementary text. Essential information must not live only in a tooltip. */
  content: ReactNode;
  side?: TooltipSide;
  /** Use "start" for triggers near the left screen edge (no automatic collision handling yet). */
  align?: TooltipAlign;
  /** One focusable element (button, link, input). It receives `aria-describedby`. */
  children: ReactElement<DescribedChildProps>;
  className?: string | undefined;
}

/**
 * Accessible tooltip (WCAG 1.4.13): opens on hover and keyboard focus, stays open while the
 * pointer is over it, and closes with Escape without moving focus.
 */
export function Tooltip({
  content,
  side = "top",
  align = "center",
  children,
  className,
}: TooltipProps) {
  const tooltipId = useId();
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focused = useRef(false);

  const clearTimer = useCallback(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const show = useCallback(
    (delayMs: number) => {
      clearTimer();
      if (delayMs === 0) {
        setOpen(true);
        return;
      }
      timer.current = setTimeout(() => setOpen(true), delayMs);
    },
    [clearTimer],
  );

  const hide = useCallback(
    (delayMs: number) => {
      clearTimer();
      if (delayMs === 0) {
        setOpen(false);
        return;
      }
      timer.current = setTimeout(() => setOpen(false), delayMs);
    },
    [clearTimer],
  );

  useEffect(() => clearTimer, [clearTimer]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        hide(0);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, hide]);

  const existing = children.props["aria-describedby"];
  const trigger = cloneElement(children, {
    "aria-describedby": existing ? `${existing} ${tooltipId}` : tooltipId,
  });

  return (
    // The wrapper is not interactive itself: it only observes hover and focus events that bubble
    // up from the focusable trigger inside it (and from the tooltip, for the hover bridge).
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <span
      className={cx("relative inline-flex", className)}
      onMouseEnter={() => show(TOOLTIP_HOVER_DELAY_MS)}
      onMouseLeave={() => {
        // Keyboard focus keeps the description available even if the pointer wanders off.
        if (!focused.current) {
          hide(TOOLTIP_CLOSE_DELAY_MS);
        }
      }}
      onFocus={() => {
        focused.current = true;
        show(0);
      }}
      onBlur={() => {
        focused.current = false;
        hide(0);
      }}
    >
      {trigger}
      <span
        id={tooltipId}
        role="tooltip"
        hidden={!open}
        className={cx(
          "absolute z-(--z-tooltip)",
          SIDE_STYLES[side],
          (side === "top" || side === "bottom") && ALIGN_STYLES[align],
        )}
      >
        <span className="block rounded-md border border-border-strong bg-surface-raised px-3 py-1.5 text-sm whitespace-nowrap text-foreground shadow-raised">
          {content}
        </span>
      </span>
    </span>
  );
}
