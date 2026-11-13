/**
 * Mouse look in a walkable room (docs/adr/0017): a click on the canvas locks the pointer to it and
 * the mouse then turns the view without a button held, like a game; Esc (the browser's own) frees
 * it again. Small and DOM-only so it is tested with fakes.
 */

/** What a pointer lock request needs of the element and its document (a canvas, in the app). */
export interface LockTarget {
  requestPointerLock(options?: { unadjustedMovement?: boolean }): Promise<void> | void;
  ownerDocument: { readonly pointerLockElement: unknown };
}

/**
 * Asks for the pointer lock, with raw mouse movement where the browser offers it (no OS
 * acceleration, as in games) and plainly where it does not. A refusal (no user gesture, an iframe
 * without permission, a browser without the API) is silent: the drag to look keeps working.
 */
export function requestLook(target: LockTarget): void {
  const plain = () => {
    try {
      const result = target.requestPointerLock();
      if (result instanceof Promise) result.catch(() => undefined);
    } catch {
      // No pointer lock here: the drag to look stays.
    }
  };
  try {
    const result = target.requestPointerLock({ unadjustedMovement: true });
    // Browsers that know the option but not raw movement on this platform reject: ask plainly.
    if (result instanceof Promise) result.catch(plain);
  } catch {
    plain();
  }
}

/** Is the pointer locked to `target`? */
export function isLookLocked(target: LockTarget): boolean {
  return target.ownerDocument.pointerLockElement === target;
}

/**
 * The movement of one locked mouse event, limited to `maxPx` each way: some browsers report one
 * spurious leap when the lock begins or the window regains focus.
 */
export function lockedDelta(movement: number, maxPx: number): number {
  if (!Number.isFinite(movement)) return 0;
  return Math.max(-maxPx, Math.min(maxPx, movement));
}
