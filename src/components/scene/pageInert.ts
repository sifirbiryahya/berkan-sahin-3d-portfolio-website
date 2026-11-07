import { PAGE_CONTENT_ID } from "@/config/site";

/**
 * Who currently wants the page behind the scene's overlays to be inert (not focusable, not
 * clickable, hidden from assistive technology): the loading screen, the door transition and the
 * settings dialog. The
 * page is inert while anyone holds it, so one overlay going away cannot free it for another.
 */
const holders = new Set<string>();
/** Controls whose focus is waiting for the page to be free again. */
const waiting = new Set<HTMLElement>();

export function holdPageInert(holder: string, inert: boolean): void {
  if (inert) holders.add(holder);
  else holders.delete(holder);
  const page = document.getElementById(PAGE_CONTENT_ID);
  if (page) page.inert = holders.size > 0;
  if (holders.size === 0) flushWaiting();
}

function flushWaiting(): void {
  const targets = [...waiting];
  waiting.clear();
  for (const element of targets) {
    // Only when nothing else took the focus meanwhile: it is still lost on <body>.
    const active = document.activeElement;
    if (element.isConnected && (active === null || active === document.body)) element.focus();
  }
}

/**
 * Focuses `element` as soon as the page is not inert any more, if the focus is still on <body> by
 * then. A dialog that closes while the loading screen holds the page (simple mode was switched off
 * and the scene is loading) cannot hand the focus back to its button: the button is inert. Without
 * this the keyboard user would be dropped at the top of the page.
 */
export function focusWhenPageFree(element: HTMLElement): void {
  if (holders.size === 0) {
    element.focus();
    return;
  }
  waiting.add(element);
}
