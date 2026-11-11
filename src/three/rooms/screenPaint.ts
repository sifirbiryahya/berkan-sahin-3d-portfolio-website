import { fittedSize, type ScreenOp, type ScreenText } from "./screenLayout";

/** The font families of the picture: the site's own (CSS variables set by next/font), with fallbacks. */
export interface ScreenFonts {
  serif: string;
  sans: string;
}

const SERIF_VARIABLE = "--font-playfair";
const SANS_VARIABLE = "--font-inter";
const SERIF_FALLBACK = "Georgia, serif";
const SANS_FALLBACK = "system-ui, sans-serif";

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

function fontOf(text: ScreenText, size: number, fonts: ScreenFonts): string {
  return `${text.weight} ${size}px ${text.family === "serif" ? fonts.serif : fonts.sans}`;
}

/** The fonts the picture uses, as `document.fonts.load` wants them (one per family and weight). */
export function fontsToLoad(ops: readonly ScreenOp[], fonts: ScreenFonts): string[] {
  const wanted = new Set<string>();
  for (const op of ops) {
    if (op.kind === "text") wanted.add(fontOf(op, op.size, fonts));
  }
  return [...wanted];
}

/**
 * Draws the picture. The only code that touches a canvas: everything it draws was decided by
 * `layoutScreen`. A line that is too long is drawn smaller (`fittedSize`) and, at its smallest,
 * squeezed into the width by the canvas itself.
 */
export function paintScreen(
  context: CanvasRenderingContext2D,
  ops: readonly ScreenOp[],
  fonts: ScreenFonts,
): void {
  context.textBaseline = "alphabetic";
  context.textAlign = "left";
  for (const op of ops) {
    context.fillStyle = op.color;
    if (op.kind === "rect") {
      context.fillRect(op.x, op.y, op.width, op.height);
      continue;
    }
    context.font = fontOf(op, op.size, fonts);
    const size = fittedSize(op, context.measureText(op.text).width);
    context.font = fontOf(op, size, fonts);
    context.fillText(op.text, op.x, op.y, op.maxWidth);
  }
}
