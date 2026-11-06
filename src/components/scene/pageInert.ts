import { PAGE_CONTENT_ID } from "@/config/site";

/**
 * Who currently wants the page behind the scene's overlays to be inert (not focusable, not
 * clickable, hidden from assistive technology): the loading screen and the door transition. The
 * page is inert while anyone holds it, so one overlay going away cannot free it for another.
 */
const holders = new Set<string>();

export function holdPageInert(holder: string, inert: boolean): void {
  if (inert) holders.add(holder);
  else holders.delete(holder);
  const page = document.getElementById(PAGE_CONTENT_ID);
  if (page) page.inert = holders.size > 0;
}
