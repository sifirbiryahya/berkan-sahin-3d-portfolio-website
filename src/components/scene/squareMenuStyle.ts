/**
 * One entry of the square's bar (a link, or the districts button): shared by the bar's parts.
 * Below 400 px six entries share a phone's width: smaller text and less padding keep every label
 * inside its slot (the districts entry shows its icon only there).
 */
export const BAR_ITEM_CLASS =
  "flex min-h-14 w-full min-w-0 flex-col items-center justify-center gap-1 rounded-lg border border-transparent px-0.5 py-2 text-center text-[0.625rem] break-words min-[400px]:px-2 min-[400px]:text-xs text-foreground transition-[background-color,border-color] duration-(--duration-base) ease-out-soft hover:border-border-strong hover:bg-secondary/10 data-[highlighted=true]:border-border-strong data-[highlighted=true]:bg-secondary/10 sm:flex-row sm:gap-2 sm:text-sm";
