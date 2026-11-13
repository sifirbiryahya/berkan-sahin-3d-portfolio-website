import { ROOM_FEED } from "@/config/roomScreen";

/**
 * Where the feed on the wall of the posts room is scrolled to, and which post is selected
 * (docs/adr/0015). Plain logic, unit-tested. Every length is in feed widths (the column's width is
 * 1), so nothing here depends on the size of the texture the feed is drawn into.
 *
 * The picture on the wall is a window `window` tall onto the column. `offset` is how far down the
 * column the window's top is; `target` is where it eases to. The selected post is the one the
 * toolbar's "open" opens and the frame on the wall marks: stepping selects a post and scrolls to
 * it; scrolling freely selects the post under a line that slides from near the top of the window
 * (at the top of the feed) to near its bottom (at the end), so every post can be selected.
 */

export interface FeedBoxW {
  top: number;
  bottom: number;
}

export interface FeedGeometry {
  /** The whole column. */
  height: number;
  /** The picture's height (the window onto the column). */
  window: number;
  boxes: readonly FeedBoxW[];
  /** The posts' slugs, in the order of `boxes`. */
  slugs: readonly string[];
}

export interface FeedScroll {
  offset: number;
  target: number;
  /** The selected post; -1 when the feed has none. */
  selected: number;
}

export const FEED_TOP: FeedScroll = { offset: 0, target: 0, selected: -1 };

/** The geometry of a laid-out feed, in feed widths. */
export function feedGeometry(
  layout: { width: number; height: number; boxes: readonly (FeedBoxW & { slug: string })[] },
  aspect: number = ROOM_FEED.aspect,
): FeedGeometry {
  const { width } = layout;
  return {
    height: layout.height / width,
    window: 1 / aspect,
    boxes: layout.boxes.map((box) => ({ top: box.top / width, bottom: box.bottom / width })),
    slugs: layout.boxes.map((box) => box.slug),
  };
}

export function maxOffset(geometry: FeedGeometry): number {
  return Math.max(0, geometry.height - geometry.window);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** The post at a height of the column: the one it falls on, the next one in a gap, the last below all. */
export function itemAtLine(boxes: readonly FeedBoxW[], y: number): number {
  if (boxes.length === 0) return -1;
  const index = boxes.findIndex((box) => box.bottom >= y);
  return index === -1 ? boxes.length - 1 : index;
}

/** The line the selection follows while the visitor scrolls freely, at an offset. */
export function focusLine(
  geometry: FeedGeometry,
  offset: number,
  shares: { focusFrom: number; focusTo: number } = ROOM_FEED.scroll,
): number {
  const max = maxOffset(geometry);
  const along = max === 0 ? 0 : clamp(offset / max, 0, 1);
  const share = shares.focusFrom + (shares.focusTo - shares.focusFrom) * along;
  return offset + geometry.window * share;
}

/**
 * Scrolls by `delta` (feed widths; positive goes down the feed), within the column. The selected
 * post stays selected while it is still whole in the picture (a nudge after a step does not move
 * the selection on); otherwise, and at either end of the feed, the post under the focus line is.
 */
export function scrollBy(state: FeedScroll, geometry: FeedGeometry, delta: number): FeedScroll {
  const max = maxOffset(geometry);
  const target = clamp(state.target + delta, 0, max);
  const current = geometry.boxes[state.selected];
  const whole =
    current !== undefined &&
    target > 0 &&
    target < max &&
    current.top >= target &&
    current.bottom <= target + geometry.window;
  const selected = whole ? state.selected : itemAtLine(geometry.boxes, focusLine(geometry, target));
  if (target === state.target && selected === state.selected) return state;
  return { ...state, target, selected };
}

/**
 * Selects a post (clamped to the feed) and scrolls so that its top is a little below the top of
 * the picture, as far as the column allows.
 */
export function selectItem(
  state: FeedScroll,
  geometry: FeedGeometry,
  index: number,
  margin: number = ROOM_FEED.scroll.snapMargin,
): FeedScroll {
  const { boxes } = geometry;
  if (boxes.length === 0) return state.selected === -1 ? state : { ...state, selected: -1 };
  const selected = clamp(Math.round(index), 0, boxes.length - 1);
  const box = boxes[selected];
  const target = box === undefined ? state.target : clamp(box.top - margin, 0, maxOffset(geometry));
  if (target === state.target && selected === state.selected) return state;
  return { ...state, target, selected };
}

/**
 * The feed was laid out again (the site's fonts arrived, the posts changed) or for the first
 * time: the same post stays selected, found by its slug (the first one at first, or when it is
 * gone), and the scroll stays inside the new column.
 */
export function relayout(
  state: FeedScroll,
  geometry: FeedGeometry,
  previousSlug: string | null = null,
): FeedScroll {
  const max = maxOffset(geometry);
  const count = geometry.boxes.length;
  const found = previousSlug === null ? -1 : geometry.slugs.indexOf(previousSlug);
  const kept = found === -1 ? (previousSlug === null ? state.selected : 0) : found;
  const selected = count === 0 ? -1 : clamp(kept === -1 ? 0 : kept, 0, count - 1);
  return {
    offset: clamp(state.offset, 0, max),
    target: clamp(state.target, 0, max),
    selected,
  };
}

/**
 * Where a free scroll comes to rest (docs/adr/0018): the nearest of the feed's stops, which are
 * its top (the heading, with the first post selected) and each post scrolled to as a step would.
 */
export function snapScroll(
  state: FeedScroll,
  geometry: FeedGeometry,
  margin: number = ROOM_FEED.scroll.snapMargin,
): FeedScroll {
  const { boxes } = geometry;
  if (boxes.length === 0) return state;
  const max = maxOffset(geometry);
  let best = { target: 0, selected: 0 };
  boxes.forEach((box, index) => {
    const target = clamp(box.top - margin, 0, max);
    if (Math.abs(target - state.target) < Math.abs(best.target - state.target))
      best = { target, selected: index };
  });
  if (best.target === state.target && best.selected === state.selected) return state;
  return { ...state, ...best };
}

/**
 * The next offset on the way to the target: an ease that slows down as it arrives (exponential,
 * frame-rate independent), there at once under reduced motion or when it is close enough.
 */
export function easeOffset(
  offset: number,
  target: number,
  dt: number,
  reduced: boolean,
  rate: number = ROOM_FEED.scroll.easeRate,
  settle: number = ROOM_FEED.scroll.settle,
): number {
  if (reduced) return target;
  const next = offset + (target - offset) * (1 - Math.exp(-rate * dt));
  return Math.abs(target - next) < settle ? target : next;
}

/**
 * The post at a point of the picture (`v`: 0 at its top, 1 at its bottom) at an offset, or -1 when
 * the point is not on a post (the heading, a gap, below the last one).
 */
export function itemAtPicture(geometry: FeedGeometry, offset: number, v: number): number {
  const y = offset + clamp(v, 0, 1) * geometry.window;
  return geometry.boxes.findIndex((box) => y >= box.top && y <= box.bottom);
}

/**
 * The feed of a room while it is on the screen: its geometry once laid out and its scroll. Shared,
 * mutable, by the picture that draws it (`FeedScreen`) and the pointer that scrolls and clicks it
 * (`RoomPointerInput`), like the view's `RoomLook`.
 */
export interface FeedView {
  geometry: FeedGeometry | null;
  scroll: FeedScroll;
  /** A drag holds the feed: it does not settle until the drag ends. */
  held: boolean;
  /** Seconds since the last free scroll, while it has still to settle on a stop; null: settled. */
  idleS: number | null;
}

export function createFeedView(): FeedView {
  return { geometry: null, scroll: { ...FEED_TOP }, held: false, idleS: null };
}

/** The slug of the post at a point of the picture (see `itemAtPicture`), or null. */
export function feedSlugAt(view: FeedView, v: number): string | null {
  if (view.geometry === null) return null;
  const index = itemAtPicture(view.geometry, view.scroll.offset, v);
  return view.geometry.slugs[index] ?? null;
}

/** Scrolls a feed view freely (nothing before it is laid out); it settles on a stop later. */
export function scrollFeedView(view: FeedView, delta: number): void {
  if (view.geometry === null) return;
  view.scroll = scrollBy(view.scroll, view.geometry, delta);
  view.idleS = 0;
}

/** A drag takes the feed: it stops where it is now (an ease in progress does not jump on). */
export function holdFeedView(view: FeedView): void {
  view.held = true;
  if (view.scroll.target === view.scroll.offset) return;
  view.scroll = { ...view.scroll, target: view.scroll.offset };
  // Stopped between two stops (an ease cut short): it settles again once let go.
  view.idleS = 0;
}

/** The drag let go: the feed settles on a stop once it has been still for a moment. */
export function releaseFeedView(view: FeedView): void {
  if (!view.held) return;
  view.held = false;
  if (view.idleS !== null) view.idleS = 0;
}

/**
 * One frame of waiting after a free scroll: once it has been still for `delayS` (and no drag holds
 * it), the feed is sent to the nearest stop (`snapScroll`) and eases there.
 */
export function settleFeedView(
  view: FeedView,
  dt: number,
  delayS: number = ROOM_FEED.scroll.snapDelayS,
): void {
  if (view.idleS === null || view.held || view.geometry === null) return;
  view.idleS += dt;
  if (view.idleS < delayS) return;
  view.idleS = null;
  view.scroll = snapScroll(view.scroll, view.geometry);
}

/** A drag moves the feed at once, with no ease: the point under the pointer stays under it. */
export function dragFeedView(view: FeedView, delta: number): void {
  scrollFeedView(view, delta);
  view.scroll = { ...view.scroll, offset: view.scroll.target };
}

/** The feed was laid out (again): its new geometry, the same post selected as before. */
export function layOutFeedView(view: FeedView, geometry: FeedGeometry): void {
  const previous = view.geometry?.slugs[view.scroll.selected] ?? null;
  view.geometry = geometry;
  view.scroll = relayout(view.scroll, geometry, previous);
}

/** Selects the post `delta` places from the selected one (a toolbar step, Page Up / Page Down). */
export function stepFeedView(view: FeedView, delta: number): void {
  if (view.geometry === null) return;
  view.scroll = selectItem(view.scroll, view.geometry, view.scroll.selected + delta);
  // A step lands on a stop itself.
  view.idleS = null;
}

/** One frame of the scroll's ease towards its target; returns the offset it has reached. */
export function easeFeedView(view: FeedView, dt: number, reduced: boolean): number {
  const { scroll } = view;
  const offset = easeOffset(scroll.offset, scroll.target, dt, reduced);
  if (offset !== scroll.offset) view.scroll = { ...scroll, offset };
  return offset;
}
