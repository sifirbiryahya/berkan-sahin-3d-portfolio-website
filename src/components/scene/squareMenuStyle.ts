/**
 * One entry of the square's bar (a link, or the districts button): shared by the bar's parts. The
 * layout follows the room there is in rem (the `bar-*` variants of globals.css): icon beside label,
 * label under icon, smaller labels, and on the tightest screens icons only (the labels stay for
 * screen readers).
 */
export const BAR_ITEM_CLASS =
  "flex min-h-14 w-full min-w-0 flex-col items-center justify-center gap-1 rounded-lg border border-transparent px-2 py-2 text-center text-xs break-words text-foreground transition-[background-color,border-color] duration-(--duration-base) ease-out-soft hover:border-border-strong hover:bg-secondary/10 data-[highlighted=true]:border-border-strong data-[highlighted=true]:bg-secondary/10 bar-row:flex-row bar-row:gap-2 bar-row:text-sm bar-small:px-0.5 bar-small:text-[0.625rem] bar-icons:min-h-11 bar-icons:px-0.5 bar-icons:py-1";
