import { ROOM_SCREEN, ROOM_SCREEN_TEXT } from "@/config/roomScreen";
import type { ScreenSummary } from "@/lib/screenSummary";

/**
 * The picture on a room's projection screen as a list of things to draw (docs/adr/0013): pure, so
 * the layout is unit-tested without a canvas. `screenPaint` only carries these out. Coordinates are
 * pixels of the picture, y down; a text's `y` is its baseline.
 */
export interface ScreenRect {
  kind: "rect";
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

export interface ScreenText {
  kind: "text";
  text: string;
  x: number;
  y: number;
  /** Font size in pixels; the painter may draw smaller (down to `minSize`) to fit `maxWidth`. */
  size: number;
  minSize: number;
  maxWidth: number;
  family: "serif" | "sans";
  weight: number;
  color: string;
}

export type ScreenOp = ScreenRect | ScreenText;

export interface ScreenSize {
  width: number;
  height: number;
}

const WEIGHT_BOLD = 600;
const WEIGHT_REGULAR = 400;

/** The size of the picture's texture for a width: the screen's own shape, in whole pixels. */
export function screenSize(width: number): ScreenSize {
  return { width, height: Math.round(width / ROOM_SCREEN.aspect) };
}

/**
 * Lays the summary out: the name and the title at the top, a short rule, then a label and a value
 * per row, and a closing line that says where the rest is. Everything scales with the height, so
 * the picture looks the same at every texture size.
 */
export function layoutScreen(summary: ScreenSummary, size: ScreenSize): ScreenOp[] {
  const { layout, colors } = ROOM_SCREEN;
  const { width, height } = size;
  const left = width * layout.marginX;
  const maxWidth = width - left * 2;
  const text = (
    value: string,
    y: number,
    share: number,
    family: ScreenText["family"],
    weight: number,
    color: string,
  ): ScreenText => ({
    kind: "text",
    text: value,
    x: left,
    y: height * y,
    size: height * share,
    minSize: height * share * layout.minShrink,
    maxWidth,
    family,
    weight,
    color,
  });

  const ops: ScreenOp[] = [
    { kind: "rect", x: 0, y: 0, width, height, color: colors.background },
    text(summary.name, layout.nameY, layout.nameSize, "serif", WEIGHT_BOLD, colors.name),
    text(summary.title, layout.titleY, layout.titleSize, "sans", WEIGHT_REGULAR, colors.title),
    {
      kind: "rect",
      x: left,
      y: height * layout.ruleY,
      width: width * layout.ruleWidth,
      height: Math.max(1, height * layout.ruleHeight),
      color: colors.rule,
    },
  ];
  summary.rows.forEach((row, index) => {
    const y = layout.rowsTop + index * layout.rowStep;
    ops.push(
      text(row.label, y, layout.labelSize, "sans", WEIGHT_BOLD, colors.label),
      text(row.value, y + layout.valueDrop, layout.valueSize, "sans", WEIGHT_REGULAR, colors.value),
    );
  });
  ops.push(
    text(ROOM_SCREEN_TEXT.hint, layout.hintY, layout.hintSize, "sans", WEIGHT_REGULAR, colors.hint),
  );
  return ops;
}

/**
 * The size a text is drawn at: its own size when it fits, smaller in proportion when it does not,
 * never below its minimum (the painter then lets the canvas squeeze it into the width).
 * `measuredWidth` is the width of the text at `text.size`.
 */
export function fittedSize(text: ScreenText, measuredWidth: number): number {
  if (measuredWidth <= text.maxWidth || measuredWidth <= 0) return text.size;
  return Math.max(text.minSize, (text.size * text.maxWidth) / measuredWidth);
}
