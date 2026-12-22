/**
 * A link of the settings panel was followed to another page. The panel gives the focus back to the
 * gear as it closes, and the gear goes away with the page, so the focus would fall to <body>: the
 * page that opens takes this mark and focuses its own content (`FocusAfterSettingsLink`).
 */
let followed = false;

/** Marks that a link of the panel was followed in this tab (or, with `false`, that none was). */
export function markSettingsLinkFollowed(value: boolean): void {
  followed = value;
}

/** Was the page opened from the panel's link? Read once: the mark is taken away. */
export function takeSettingsLinkFollowed(): boolean {
  const was = followed;
  followed = false;
  return was;
}
