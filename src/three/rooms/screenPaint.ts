import {
  fittedSize,
  type MeasureText,
  type ScreenFade,
  type ScreenFont,
  type ScreenImage,
  type ScreenOp,
  type ScreenText,
} from "./screenLayout";

/** The font families of the picture: the site's own (CSS variables set by next/font), with fallbacks. */
export interface ScreenFonts {
  serif: string;
  sans: string;
}

const SERIF_VARIABLE = "--font-playfair";
const SANS_VARIABLE = "--font-inter";
const SERIF_FALLBACK = "Georgia, serif";
const SANS_FALLBACK = "system-ui, sans-serif";
const OPAQUE = "rgba(0, 0, 0, 1)";
const CLEAR = "rgba(0, 0, 0, 0)";
const HALF = 2;

/**
 * The site's font families as a canvas can name them. next/font gives the families generated
 * names and publishes them as CSS variables on the root element; a canvas cannot read a variable,
 * so the names are resolved here.
 */
export function readScreenFonts(): ScreenFonts {
  const style = getComputedStyle(document.documentElement);
  const family = (variable: string, fallback: string) => {
    const own = style.getPropertyValue(variable).trim();
    return own === "" ? fallback : `${own}, ${fallback}`;
  };
  return {
    serif: family(SERIF_VARIABLE, SERIF_FALLBACK),
    sans: family(SANS_VARIABLE, SANS_FALLBACK),
  };
}

function fontOf(font: ScreenFont, size: number, fonts: ScreenFonts): string {
  return `${font.weight} ${size}px ${font.family === "serif" ? fonts.serif : fonts.sans}`;
}

function isText(op: { kind: string }): op is ScreenText {
  return op.kind === "text";
}

/** The fonts the picture uses, as `document.fonts.load` wants them (one per family and weight). */
export function fontsToLoad(ops: readonly { kind: string }[], fonts: ScreenFonts): string[] {
  const wanted = new Set<string>();
  for (const op of ops) {
    if (isText(op)) wanted.add(fontOf(op, op.size, fonts));
  }
  return [...wanted];
}

/** The layout's measure, carried out by a canvas with the site's fonts. */
export function canvasMeasure(context: CanvasRenderingContext2D, fonts: ScreenFonts): MeasureText {
  return (text, font) => {
    context.font = fontOf(font, font.size, fonts);
    return context.measureText(text).width;
  };
}

/**
 * Fades the picture out at its edges: what is drawn keeps its colour and loses its alpha towards
 * every side, so the picture's border melts into the wall like projected light.
 */
export function fadeEdges(context: CanvasRenderingContext2D, fade: ScreenFade): void {
  const { width, height } = context.canvas;
  const edge = Math.min(fade.width, width / HALF, height / HALF);
  if (edge <= 0) return;
  context.save();
  context.globalCompositeOperation = "destination-in";
  const across = context.createLinearGradient(0, 0, width, 0);
  across.addColorStop(0, CLEAR);
  across.addColorStop(edge / width, OPAQUE);
  across.addColorStop(1 - edge / width, OPAQUE);
  across.addColorStop(1, CLEAR);
  context.fillStyle = across;
  context.fillRect(0, 0, width, height);
  const down = context.createLinearGradient(0, 0, 0, height);
  down.addColorStop(0, CLEAR);
  down.addColorStop(edge / height, OPAQUE);
  down.addColorStop(1 - edge / height, OPAQUE);
  down.addColorStop(1, CLEAR);
  context.fillStyle = down;
  context.fillRect(0, 0, width, height);
  context.restore();
}

/**
 * Draws one line of text, smaller when it is too long (`fittedSize`) and, at its smallest,
 * squeezed into its width by the canvas itself. `dy` moves it (the feed's scroll).
 */
export function drawText(
  context: CanvasRenderingContext2D,
  op: ScreenText,
  fonts: ScreenFonts,
  dy = 0,
): void {
  context.fillStyle = op.color;
  context.textAlign = op.align;
  context.font = fontOf(op, op.size, fonts);
  const size = fittedSize(op, context.measureText(op.text).width);
  context.font = fontOf(op, size, fonts);
  context.fillText(op.text, op.x, op.y + dy, op.maxWidth);
}

/** The pictures of a document that have loaded, by their path. */
export type ScreenImages = ReadonlyMap<
  string,
  CanvasImageSource & { width: number; height: number }
>;

const NO_IMAGES: ScreenImages = new Map();

/** The same-origin pictures a document draws (its photo), once each. */
export function imagesToLoad(ops: readonly ScreenOp[]): string[] {
  return [...new Set(ops.filter((op) => op.kind === "image").map((op) => op.src))];
}

/** The part of a picture that fills a box when it is cropped to cover it, centred. */
export function coverCrop(
  box: { width: number; height: number },
  picture: { width: number; height: number },
): { sx: number; sy: number; sw: number; sh: number } {
  const scale = Math.max(box.width / picture.width, box.height / picture.height);
  const sw = box.width / scale;
  const sh = box.height / scale;
  return { sx: (picture.width - sw) / HALF, sy: (picture.height - sh) / HALF, sw, sh };
}

function roundedBox(context: CanvasRenderingContext2D, op: ScreenImage): void {
  context.beginPath();
  context.roundRect(op.x, op.y, op.width, op.height, op.radius);
}

/**
 * Draws a picture cropped to fill its rounded box (the placeholder colour until it has loaded),
 * then its frame.
 */
function drawImage(context: CanvasRenderingContext2D, op: ScreenImage, images: ScreenImages): void {
  const picture = images.get(op.src);
  context.save();
  roundedBox(context, op);
  context.fillStyle = op.placeholder;
  context.fill();
  if (picture !== undefined && picture.width > 0 && picture.height > 0) {
    context.clip();
    const { sx, sy, sw, sh } = coverCrop(op, picture);
    context.drawImage(picture, sx, sy, sw, sh, op.x, op.y, op.width, op.height);
  }
  context.restore();
  roundedBox(context, op);
  context.strokeStyle = op.frameColor;
  context.lineWidth = op.frameWidth;
  context.stroke();
}

/**
 * Draws the picture. The only code that touches a canvas: everything it draws was decided by
 * `layoutScreen`. A line that is too long is drawn smaller (`fittedSize`) and, at its smallest,
 * squeezed into the width by the canvas itself. `images` holds the pictures that have loaded.
 */
export function paintScreen(
  context: CanvasRenderingContext2D,
  ops: readonly ScreenOp[],
  fonts: ScreenFonts,
  images: ScreenImages = NO_IMAGES,
): void {
  const { width, height } = context.canvas;
  context.clearRect(0, 0, width, height);
  context.textBaseline = "alphabetic";
  for (const op of ops) {
    if (op.kind === "fade") {
      fadeEdges(context, op);
      continue;
    }
    if (op.kind === "rect") {
      context.fillStyle = op.color;
      context.fillRect(op.x, op.y, op.width, op.height);
      continue;
    }
    if (op.kind === "image") {
      drawImage(context, op, images);
      continue;
    }
    drawText(context, op, fonts);
  }
}
