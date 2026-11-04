import { cx } from "@/lib/cx";

export type ButtonVariant = "primary" | "secondary" | "text" | "ink";
export type ButtonSize = "sm" | "md" | "lg";

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-md max-w-full text-center font-serif font-semibold select-none forced-colors:border " +
  "transition-[background-color,border-color,color,box-shadow] duration-(--duration-base) ease-out-soft " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring " +
  "disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-70";

const VARIANTS: Record<ButtonVariant, string> = {
  // Amber fill, dark text (docs/design 06 "Ana Buton").
  primary:
    "bg-secondary text-on-secondary hover:bg-secondary-400 hover:shadow-glow-secondary active:bg-secondary-600",
  // Dark surface, thin amber border, amber text ("İkincil Buton").
  secondary:
    "border border-secondary bg-transparent text-secondary hover:bg-secondary/10 active:bg-secondary/20",
  // Amber text with an arrow ("Metin Buton").
  text: "bg-transparent text-secondary underline-offset-4 hover:text-secondary-300 hover:underline",
  // Dark navy fill, light text: the "Gönder" button on parchment (docs/design 05). Its focus ring
  // is the ink outline set by the [data-surface="parchment"] rule in globals.css.
  ink: "border border-background bg-background text-foreground hover:bg-surface-raised active:bg-surface",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "min-h-9 px-3 text-sm",
  md: "min-h-11 px-5 text-base",
  lg: "min-h-12 px-6 text-lg",
};

/** Text buttons carry no box, so they only get vertical size, not horizontal padding. */
const TEXT_SIZES: Record<ButtonSize, string> = {
  sm: "min-h-9 px-1 text-sm",
  md: "min-h-11 px-1 text-base",
  lg: "min-h-12 px-1 text-lg",
};

interface ButtonStyleOptions {
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly className?: string | undefined;
}

/** Shared by Button and ButtonLink (and by plain `<a>` elements that must look like buttons). */
export function buttonStyles({
  variant = "primary",
  size = "md",
  className,
}: ButtonStyleOptions = {}): string {
  return cx(
    BASE,
    VARIANTS[variant],
    variant === "text" ? TEXT_SIZES[size] : SIZES[size],
    className,
  );
}
