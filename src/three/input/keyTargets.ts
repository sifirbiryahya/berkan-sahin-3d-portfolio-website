/** Where typing goes: keys pressed there are text, not commands. */
const TAKES_TEXT =
  "input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox'], [role='combobox']";

/** The key went to a place that takes text (a field of a form, an editable region). */
export function typesText(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(TAKES_TEXT) !== null;
}
