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

const LETTER_PREFIX = "Key";

/**
 * A letter key (W A S D) walks only while no control has the focus: a single-character shortcut
 * must not act on a focused button or link (WCAG 2.1.4). The arrows walk wherever the focus is,
 * unless a control used them itself (it calls `preventDefault`).
 */
export function letterOnControl(code: string, target: EventTarget | null): boolean {
  return code.startsWith(LETTER_PREFIX) && onControl(target);
}
