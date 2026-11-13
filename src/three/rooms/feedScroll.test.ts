import { describe, expect, it } from "vitest";

import { ROOM_FEED } from "@/config/roomScreen";

import {
  createFeedView,
  dragFeedView,
  holdFeedView,
  easeOffset,
  FEED_TOP,
  feedGeometry,
  feedSlugAt,
  itemAtLine,
  itemAtPicture,
  maxOffset,
  relayout,
  scrollBy,
  scrollFeedView,
  selectItem,
  settleFeedView,
  releaseFeedView,
  snapScroll,
  stepFeedView,
  type FeedGeometry,
  type FeedScroll,
  type FeedView,
} from "./feedScroll";

/**
 * Four posts one width tall, a fifth of a width apart, under a heading half a width tall, seen
 * through a window taller than a post (the scroll logic does not depend on the picture's shape).
 */
const WINDOW = 1 / 0.7;
const geometry: FeedGeometry = {
  height: 5.3,
  window: WINDOW,
  boxes: [0, 1, 2, 3].map((index) => ({ top: 0.5 + index * 1.2, bottom: 1.5 + index * 1.2 })),
  slugs: ["a", "b", "c", "d"],
};
const MAX = geometry.height - geometry.window;
const start = relayout(FEED_TOP, geometry);

describe("feedGeometry", () => {
  it("measures the column in feed widths, whatever the texture's size", () => {
    const small = feedGeometry({
      width: 500,
      height: 1500,
      boxes: [{ slug: "a", top: 100, bottom: 600 }],
    });
    const large = feedGeometry({
      width: 1000,
      height: 3000,
      boxes: [{ slug: "a", top: 200, bottom: 1200 }],
    });

    expect(small).toEqual(large);
    expect(small.height).toBe(3);
    expect(small.window).toBeCloseTo(1 / ROOM_FEED.aspect);
  });
});

describe("selection and scrolling", () => {
  it("starts at the top with the first post selected", () => {
    expect(start).toEqual({ offset: 0, target: 0, selected: 0 });
    expect(relayout(FEED_TOP, { ...geometry, boxes: [] }).selected).toBe(-1);
  });

  it("finds the post at a height: on it, the next one in a gap, the last one below all", () => {
    expect(itemAtLine(geometry.boxes, 0)).toBe(0);
    expect(itemAtLine(geometry.boxes, 1.6)).toBe(1);
    expect(itemAtLine(geometry.boxes, 99)).toBe(3);
    expect(itemAtLine([], 1)).toBe(-1);
  });

  it("scrolls within the column and selects the post under the sliding line", () => {
    const down = scrollBy(start, geometry, 99);

    expect(down.target).toBeCloseTo(MAX);
    expect(down.selected).toBe(3);
    expect(scrollBy(down, geometry, 1)).toBe(down);
    const up = scrollBy(down, geometry, -99);
    expect(up.target).toBe(0);
    expect(up.selected).toBe(0);
  });

  it("can select every post by scrolling, the first and the last included", () => {
    const seen = new Set<number>();
    let state = start;
    for (let step = 0; step < 200; step += 1) {
      state = scrollBy(state, geometry, MAX / 100);
      seen.add(state.selected);
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3]);
  });

  it("steps to a post and scrolls its top just below the top of the picture, as far as it can", () => {
    const second = selectItem(start, geometry, 1);
    expect(second.selected).toBe(1);
    expect(second.target).toBeCloseTo(1.7 - ROOM_FEED.scroll.snapMargin);

    const last = selectItem(second, geometry, 3);
    expect(last.target).toBeCloseTo(Math.min(MAX, 4.1 - ROOM_FEED.scroll.snapMargin));
    expect(selectItem(last, geometry, 9).selected).toBe(3);
    expect(selectItem(last, geometry, -2).selected).toBe(0);
  });

  it("keeps a stepped-to post selected through a nudge, as long as it is whole in view", () => {
    const stepped = selectItem(start, geometry, 2);
    const nudged = scrollBy(stepped, geometry, 0.02);

    expect(nudged.selected).toBe(2);
    // Scrolled until the post is no longer whole: the focus line decides again.
    expect(scrollBy(nudged, geometry, 0.5).selected).not.toBe(2);
  });

  it("finds the selected post again by its slug when the feed changes", () => {
    const reordered = { ...geometry, slugs: ["d", "c", "b", "a"] };

    expect(relayout({ offset: 0, target: 0, selected: 1 }, reordered, "b").selected).toBe(2);
    expect(relayout({ offset: 0, target: 0, selected: 3 }, reordered, "gone").selected).toBe(0);
  });

  it("keeps the scroll inside a column that got shorter", () => {
    const shorter = {
      ...geometry,
      height: geometry.window + 0.5,
      boxes: geometry.boxes.slice(0, 2),
    };
    const kept = relayout({ offset: 3, target: 3, selected: 3 }, shorter);

    expect(kept).toEqual({ offset: maxOffset(shorter), target: maxOffset(shorter), selected: 1 });
  });

  it("finds the post at a point of the picture, and none on the heading", () => {
    expect(itemAtPicture(geometry, 0, 0.05)).toBe(-1);
    expect(itemAtPicture(geometry, 0, 0.5)).toBe(0);
    expect(itemAtPicture(geometry, MAX, 1)).toBe(-1);
    expect(itemAtPicture(geometry, MAX, 0.8)).toBe(3);
  });
});

describe("easeOffset", () => {
  it("eases towards the target, arrives when close, and jumps under reduced motion", () => {
    const next = easeOffset(0, 1, 1 / 60, false);
    expect(next).toBeGreaterThan(0);
    expect(next).toBeLessThan(1);
    expect(easeOffset(0.9999, 1, 1 / 60, false)).toBe(1);
    expect(easeOffset(0, 1, 1 / 60, true)).toBe(1);
  });
});

describe("FeedView", () => {
  const viewOf = (scroll: FeedScroll): FeedView => ({ ...createFeedView(), geometry, scroll });

  it("does not scroll before the feed is laid out", () => {
    const view = createFeedView();
    scrollFeedView(view, 1);
    expect(view.scroll).toEqual(FEED_TOP);

    view.geometry = geometry;
    view.scroll = start;
    scrollFeedView(view, 1);
    expect(view.scroll.target).toBe(1);
  });

  it("stops an ease where it is when a drag takes over", () => {
    const view = viewOf({ offset: 0.2, target: 1, selected: 0 });
    holdFeedView(view);

    expect(view.scroll).toEqual({ offset: 0.2, target: 0.2, selected: 0 });
  });

  it("drags the feed at once, without easing", () => {
    const view = viewOf(start);
    dragFeedView(view, 0.4);

    expect(view.scroll.offset).toBe(0.4);
    expect(view.scroll.target).toBe(0.4);
  });

  it("names the post under a point of the picture", () => {
    const view = viewOf(start);

    expect(feedSlugAt(view, 0.5)).toBe("a");
    expect(feedSlugAt(view, 0.02)).toBeNull();
    expect(feedSlugAt(createFeedView(), 0.5)).toBeNull();
  });

  it("settles a free scroll on the nearest post once it has been still for a moment", () => {
    const { snapDelayS, snapMargin } = ROOM_FEED.scroll;
    const view = viewOf(start);
    scrollFeedView(view, 1.4);
    settleFeedView(view, snapDelayS / 2);
    expect(view.scroll.target).toBe(1.4);

    settleFeedView(view, snapDelayS);
    // The second post's stop (1.7 less the margin) is nearer than the first's.
    expect(view.scroll.target).toBeCloseTo(1.7 - snapMargin);
    expect(view.scroll.selected).toBe(1);
    expect(view.idleS).toBeNull();
  });

  it("does not settle while a drag holds the feed, and does once it lets go", () => {
    const { snapDelayS } = ROOM_FEED.scroll;
    const view = viewOf(start);
    holdFeedView(view);
    dragFeedView(view, 1.4);
    settleFeedView(view, snapDelayS * 2);
    expect(view.scroll.target).toBe(1.4);

    releaseFeedView(view);
    settleFeedView(view, snapDelayS * 2);
    expect(view.scroll.selected).toBe(1);
    expect(view.scroll.target).not.toBe(1.4);
  });

  it("settles again after a press that stops an ease between two stops", () => {
    const view = viewOf({ offset: 0.9, target: 1.7 - ROOM_FEED.scroll.snapMargin, selected: 1 });
    holdFeedView(view);
    releaseFeedView(view);
    settleFeedView(view, ROOM_FEED.scroll.snapDelayS);

    expect(view.scroll.target).not.toBe(0.9);
    expect(view.idleS).toBeNull();
  });

  it("has the top of the feed as a stop too, and a step needs no settling", () => {
    expect(snapScroll({ offset: 0.1, target: 0.1, selected: 0 }, geometry).target).toBe(0);

    const view = viewOf(start);
    scrollFeedView(view, 0.3);
    stepFeedView(view, 1);
    expect(view.idleS).toBeNull();
  });
});
