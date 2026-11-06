/**
 * Keyboard focus containment for modal dialogs (WCAG 2.1.2 allows a trap only while it is a dialog
 * the visitor can leave with Escape). DOM helpers, no React.
 */

const FOCUSABLE = "a[href], button, input, select, textarea, [tabindex]";

/** Is this radio button a Tab stop? In a group it is the checked one, or the first when none is. */
function isRadioTabStop(radio: HTMLInputElement, root: HTMLElement): boolean {
  if (radio.name === "") return true;
  const group = Array.from(root.querySelectorAll<HTMLInputElement>('input[type="radio"]')).filter(
    (candidate) => candidate.name === radio.name && !candidate.disabled,
  );
  const checked = group.find((candidate) => candidate.checked);
  return (checked ?? group[0]) === radio;
}

/** The elements Tab visits inside `root`, in order. */
export function tabbableElements(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((element) => {
    if (element.tabIndex < 0 || element.matches(":disabled")) return false;
    if (element.closest("[hidden], [inert]") !== null) return false;
    return !(
      element instanceof HTMLInputElement &&
      element.type === "radio" &&
      !isRadioTabStop(element, root)
    );
  });
}

/**
 * Call from a keydown handler of the dialog: Tab on the last element goes to the first and
 * Shift+Tab on the first goes to the last. Returns true when it moved the focus (and so called
 * preventDefault); any other key, or a Tab that stays inside, is left to the browser.
 */
export function trapTab(
  event: Pick<KeyboardEvent, "key" | "shiftKey" | "preventDefault">,
  root: HTMLElement,
): boolean {
  if (event.key !== "Tab") return false;
  const items = tabbableElements(root);
  const first = items[0];
  const last = items[items.length - 1];
  if (first === undefined || last === undefined) {
    event.preventDefault();
    root.focus();
    return true;
  }
  const active = document.activeElement;
  const outside = !(active instanceof HTMLElement) || !root.contains(active) || active === root;
  if (event.shiftKey ? active === first || outside : active === last || outside) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
    return true;
  }
  return false;
}
