/** Where typing goes: keys pressed there are text, not commands. */
const TAKES_TEXT =
  "input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox'], [role='combobox']";

/** The key went to a place that takes text (a field of a form, an editable region). */
export function typesText(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(TAKES_TEXT) !== null;
}

/** Controls a key may be meant for (a voice command typed into a focused button, say). */
const CONTROLS =
  "a[href], button, summary, [role='button'], [role='link'], [role='menuitem'], [role='tab']";

/** The key went to a focused control (a link, a button): its keys are the control's own. */
export function onControl(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(CONTROLS) !== null;
}
