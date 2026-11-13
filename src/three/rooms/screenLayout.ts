import { ROOM_SCREEN, ROOM_SCREEN_TEXT } from "@/config/roomScreen";
import type { DocumentProjection, ProjectionBlock } from "@/lib/projection";

/**
 * The picture of a room's projection as a list of things to draw (docs/adr/0014): pure, so the
 * layout is unit-tested without a canvas. `screenPaint` only carries these out. Coordinates are
 * pixels of the picture, y down; a text's `y` is its baseline.
 *
 * Wrapping needs the width of a text in a font: the painter passes its canvas' measure, the tests
 * a fake one.
 */
export interface ScreenRect {
  kind: "rect";
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

export interface ScreenFont {
  family: "serif" | "sans";
  weight: number;
  /** Font size in pixels. */
  size: number;
}

export interface ScreenText extends ScreenFont {
  kind: "text";
  text: string;
  /** Where the line starts (left-aligned) or ends (right-aligned). */
  x: number;
  y: number;
  align: "left" | "right";
  /** The painter may draw smaller (down to `minSize`) to fit `maxWidth`: a word too long for its line. */
  minSize: number;
  maxWidth: number;
  color: string;
}

/** The picture fades to transparent over `width` pixels at every edge (light falling on a wall). */
export interface ScreenFade {
  kind: "fade";
  width: number;
}

/**
 * A same-origin picture (the owner's photo) cropped to fill its box, with rounded corners and a
 * frame; `placeholder` fills the box until the picture has loaded.
 */
export interface ScreenImage {
  kind: "image";
  src: string;
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  frameWidth: number;
  frameColor: string;
  placeholder: string;
}

export type ScreenOp = ScreenRect | ScreenText | ScreenFade | ScreenImage;

/** Width in pixels of `text` drawn in `font`. */
export type MeasureText = (text: string, font: ScreenFont) => number;

export interface ScreenSize {
  width: number;
  height: number;
}

const WEIGHT_BOLD = 600;
const WEIGHT_REGULAR = 400;
const SPACE = " ";

/** The size of the picture's texture for a width and a shape (width over height), in whole pixels. */
export function screenSize(width: number, aspect: number = ROOM_SCREEN.aspect): ScreenSize {
  return { width, height: Math.round(width / aspect) };
}

/**
 * The shape of a document's picture: the shape of its screen on the wall, never narrower than
 * `ROOM_SCREEN.minAspect` (the shape its texture memory is budgeted at).
 */
export function documentAspect(screen: { width: number; height: number }): number {
  return Math.max(ROOM_SCREEN.minAspect, screen.width / screen.height);
}

/**
 * Breaks `text` into lines no wider than `maxWidth`, word by word. A word that is wider than the
 * line on its own gets a line of its own (the painter squeezes it).
 */
export function wrapText(
  text: string,
  maxWidth: number,
  font: ScreenFont,
  measure: MeasureText,
): string[] {
  const words = text.split(/\s+/).filter((word) => word !== "");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line === "" ? word : `${line}${SPACE}${word}`;
    if (line !== "" && measure(candidate, font) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line !== "") lines.push(line);
  return lines;
}

/** A line of a column, relative to the top of the piece it belongs to. */
interface PieceLine {
  text: string;
  /** Baseline, from the top of the piece. */
  y: number;
  /** From the left edge of the column. */
  x: number;
  font: ScreenFont;
  color: string;
}

/**
 * What flows through the columns: a section's heading or one of its blocks, never split. A heading
 * is kept with the block after it (it never ends a column on its own).
 */
interface Piece {
  lines: PieceLine[];
  height: number;
  /** Space above it, unless it starts a column. */
  gapBefore: number;
  keepWithNext: boolean;
}

/** Every size of the layout at one scale, in pixels. */
interface Metrics {
  heading: ScreenFont;
  body: ScreenFont;
  bold: ScreenFont;
  meta: ScreenFont;
  lineHeight: number;
  headingGap: number;
  blockGap: number;
  sectionGap: number;
  bulletIndent: number;
}

/**
 * The length the sections' sizes are shares of: the picture's height at the 2:1 shape, its width
 * over 2 for a taller one. A taller picture (the CV's) keeps its column text in proportion to the
 * columns' width and gains room below (filled by growing up to `maxScale`).
 */
export function screenUnit(size: ScreenSize): number {
  return Math.min(size.height, size.width / ROOM_SCREEN.aspect);
}

function metricsAt(unit: number, scale: number): Metrics {
  const { layout } = ROOM_SCREEN;
  const px = (share: number) => unit * share * scale;
  const body = px(layout.bodySize);
  return {
    heading: { family: "serif", weight: WEIGHT_BOLD, size: px(layout.headingSize) },
    body: { family: "sans", weight: WEIGHT_REGULAR, size: body },
    bold: { family: "sans", weight: WEIGHT_BOLD, size: body },
    meta: { family: "sans", weight: WEIGHT_REGULAR, size: px(layout.metaSize) },
    lineHeight: layout.lineHeight,
    headingGap: px(layout.headingGap),
    blockGap: px(layout.blockGap),
    sectionGap: px(layout.sectionGap),
    bulletIndent: body * layout.bulletIndent,
  };
}

/** Stacks wrapped lines of one font under each other, from `top`; returns the new bottom. */
function stack(
  out: PieceLine[],
  lines: readonly string[],
  top: number,
  x: number,
  font: ScreenFont,
  lineHeight: number,
  color: string,
): number {
  let bottom = top;
  for (const text of lines) {
    const step = font.size * lineHeight;
    // The baseline sits where the font's own line box would put it: a size below the line's top.
    out.push({ text, y: bottom + font.size, x, font, color });
    bottom += step;
  }
  return bottom;
}

function blockPiece(
  block: ProjectionBlock,
  width: number,
  m: Metrics,
  measure: MeasureText,
): Piece {
  const { colors } = ROOM_SCREEN;
  const lines: PieceLine[] = [];
  let bottom = 0;
  const wrap = (text: string, font: ScreenFont, maxWidth = width) =>
    wrapText(text, maxWidth, font, measure);
  switch (block.kind) {
    case "paragraph":
      bottom = stack(lines, wrap(block.text, m.body), 0, 0, m.body, m.lineHeight, colors.body);
      break;
    case "entry":
      bottom = stack(lines, wrap(block.title, m.bold), 0, 0, m.bold, m.lineHeight, colors.body);
      for (const line of block.lines) {
        bottom = stack(lines, wrap(line, m.meta), bottom, 0, m.meta, m.lineHeight, colors.meta);
      }
      break;
    case "bullet": {
      lines.push({
        text: ROOM_SCREEN_TEXT.bullet,
        y: m.body.size,
        x: 0,
        font: m.bold,
        color: colors.bullet,
      });
      const indent = m.bulletIndent;
      bottom = stack(
        lines,
        wrap(block.text, m.body, width - indent),
        0,
        indent,
        m.body,
        m.lineHeight,
        colors.body,
      );
      break;
    }
    case "group":
      bottom = stack(lines, wrap(block.label, m.bold), 0, 0, m.bold, m.lineHeight, colors.label);
      bottom = stack(lines, wrap(block.text, m.body), bottom, 0, m.body, m.lineHeight, colors.body);
      break;
  }
  return { lines, height: bottom, gapBefore: m.blockGap, keepWithNext: false };
}

/** The headings and blocks of every section, at one scale, wrapped to the column's width. */
function piecesOf(
  projection: DocumentProjection,
  columnWidth: number,
  m: Metrics,
  measure: MeasureText,
): Piece[] {
  const pieces: Piece[] = [];
  for (const section of projection.sections) {
    const lines: PieceLine[] = [];
    const height = stack(
      lines,
      wrapText(section.heading, columnWidth, m.heading, measure),
      0,
      0,
      m.heading,
      m.lineHeight,
      ROOM_SCREEN.colors.heading,
    );
    pieces.push({ lines, height, gapBefore: m.sectionGap, keepWithNext: true });
    section.blocks.forEach((block, index) => {
      const piece = blockPiece(block, columnWidth, m, measure);
      if (index === 0) piece.gapBefore = m.headingGap;
      pieces.push(piece);
    });
  }
  return pieces;
}

interface Placed {
  piece: Piece;
  column: number;
  top: number;
}

/**
 * Pours the pieces into the columns in order: a piece that does not fit under the last one starts
 * the next column (and so does a heading whose first block would not fit). When the columns run
 * out: null, or with `overflow` the last column runs on past the bottom.
 */
function flow(
  pieces: readonly Piece[],
  columns: number,
  top: number,
  bottom: number,
  overflow = false,
): Placed[] | null {
  const placed: Placed[] = [];
  let column = 0;
  let cursor = top;
  for (let index = 0; index < pieces.length; index += 1) {
    const piece = pieces[index];
    if (piece === undefined) break;
    const next = pieces[index + 1];
    const startsColumn = cursor === top;
    const y = startsColumn ? top : cursor + piece.gapBefore;
    const needed =
      piece.height + (piece.keepWithNext && next !== undefined ? next.gapBefore + next.height : 0);
    const lastColumn = column === columns - 1;
    if (!startsColumn && y + needed > bottom && !(overflow && lastColumn)) {
      if (lastColumn) return null;
      column += 1;
      cursor = top;
      index -= 1;
      continue;
    }
    // A piece (a heading with its first block) taller than a whole column cannot be placed.
    if (startsColumn && y + needed > bottom && !overflow) return null;
    placed.push({ piece, column, top: y });
    cursor = y + piece.height;
  }
  return placed;
}

/** The text op of a line: everything the painter needs, nothing it has to decide. */
function textOp(
  text: string,
  x: number,
  y: number,
  font: ScreenFont,
  color: string,
  maxWidth: number,
  align: ScreenText["align"] = "left",
): ScreenText {
  return {
    kind: "text",
    text,
    x,
    y,
    align,
    family: font.family,
    weight: font.weight,
    size: font.size,
    minSize: font.size * ROOM_SCREEN.layout.minShrink,
    maxWidth,
    color,
  };
}

/**
 * Lays a document out (the whole CV, the About page, the Contact page): the owner's photo (the CV
 * only), the name and the line under it on the left of the top band, the contact (if any) on its right, a gold rule, then every
 * section flowing through the projection's columns. When it does not fit, everything is drawn a step smaller until it does (`fitStep`, down to `minScale`), so
 * nothing has to be scrolled and nothing is cut as long as it fits at `minScale` (a document longer
 * than that is still drawn, its last column running off the bottom). Last, the edges fade out.
 */
export function layoutScreen(
  projection: DocumentProjection,
  size: ScreenSize,
  measure: MeasureText,
): ScreenOp[] {
  const { layout, colors } = ROOM_SCREEN;
  const { width, height } = size;
  const left = width * layout.marginX;
  const right = width - left;
  const inner = right - left;
  const gutter = width * layout.gutter;
  const { columns } = projection;
  const columnWidth = (inner - gutter * (columns - 1)) / columns;
  const top = height * layout.columnsTop;
  const bottom = height * layout.columnsBottom;
  const unit = screenUnit(size);

  // A short document starts larger (`maxScale`) and shrinks step by step like the CV does.
  let scale = Math.max(1, projection.maxScale);
  let placed: Placed[] | null = null;
  for (;;) {
    const m = metricsAt(unit, scale);
    placed = flow(piecesOf(projection, columnWidth, m, measure), columns, top, bottom);
    if (placed !== null) break;
    const smaller = scale * layout.fitStep;
    if (smaller < layout.minScale) {
      // Too long even at its smallest: laid out anyway, its last column running off the bottom.
      placed = flow(
        piecesOf(projection, columnWidth, metricsAt(unit, layout.minScale), measure),
        columns,
        top,
        bottom,
        true,
      );
      break;
    }
    scale = smaller;
  }

  const font = (share: number, family: ScreenFont["family"], weight: number): ScreenFont => ({
    family,
    weight,
    size: height * share,
  });
  const contactFont = font(layout.contactSize, "sans", WEIGHT_REGULAR);
  // The contact keeps to its half of the band; the photo, the name and the title to theirs.
  const half = inner / 2;
  const photoSize = height * layout.photo.size;
  const photo: ScreenImage | null =
    projection.photo === undefined
      ? null
      : {
          kind: "image",
          src: projection.photo.src,
          x: left,
          y: height * layout.photo.top,
          width: photoSize,
          height: photoSize,
          radius: height * layout.photo.radius,
          frameWidth: Math.max(1, height * layout.photo.frame),
          frameColor: colors.photoFrame,
          placeholder: colors.photoPlaceholder,
        };
  const nameLeft = photo === null ? left : left + photoSize + height * layout.photo.gap;
  const nameWidth = half - (nameLeft - left);
  const ops: ScreenOp[] = [
    { kind: "rect", x: 0, y: 0, width, height, color: colors.background },
    ...(photo === null ? [] : [photo]),
    textOp(
      projection.name,
      nameLeft,
      height * layout.nameY,
      font(layout.nameSize, "serif", WEIGHT_BOLD),
      colors.name,
      nameWidth,
    ),
    textOp(
      projection.title,
      nameLeft,
      height * layout.titleY,
      font(layout.titleSize, "sans", WEIGHT_REGULAR),
      colors.title,
      nameWidth,
    ),
    ...projection.contact.map((line, index) =>
      textOp(
        line,
        right,
        height * (layout.contactY + index * layout.contactStep),
        contactFont,
        colors.contact,
        half,
        "right",
      ),
    ),
    {
      kind: "rect",
      x: left,
      y: height * layout.ruleY,
      width: inner,
      height: Math.max(1, height * layout.ruleHeight),
      color: colors.rule,
    },
  ];

  for (const { piece, column, top: pieceTop } of placed ?? []) {
    const columnLeft = left + column * (columnWidth + gutter);
    for (const line of piece.lines) {
      ops.push(
        textOp(
          line.text,
          columnLeft + line.x,
          pieceTop + line.y,
          line.font,
          line.color,
          columnWidth - line.x,
        ),
      );
    }
  }
  ops.push({ kind: "fade", width: height * layout.edgeFade });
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
