"use client";

import { useCallback, useEffect, type MouseEvent } from "react";

import type { HouseId } from "@/config/routes";
import { highlightedHouse, useInteractionStore } from "@/store/interaction";
import { useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";

import { houseLinkAction } from "./linkIntercept";

/** A target a link can walk the character to: a house, or the middle of the square. */
export type WalkTarget = HouseId | "home";

/**
 * Shared behaviour of every link that stands for a house (the bar and the labels above the roofs):
 * a plain click walks the character to the door and in (the link still works as a link whenever the
 * 3D scene is not running), and pointer hover and keyboard focus light the house up in 3D, on its
 * label and in the bar alike, through `store/interaction`.
 */
export function useHouseLink(target: WalkTarget) {
  const houseId = target === "home" ? null : target;
  const highlighted = useInteractionStore(
    (state) => houseId !== null && highlightedHouse(state) === houseId,
  );

  const onClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>) => {
      const { status } = useSceneStore.getState();
      const navigation = useNavigationStore.getState();
      const action = houseLinkAction(event, status, navigation.phase);
      if (action === "follow") return;
      // Walking, or a transition under way: either way the browser must not follow the link too.
      event.preventDefault();
      if (action === "swallow") return;
      useInteractionStore.getState().dismissHint();
      if (action === "queue") {
        navigation.dispatch({
          type: "QUEUE_REQUEST",
          request: target === "home" ? { kind: "home" } : { kind: "house", houseId: target },
        });
        return;
      }
      navigation.dispatch(
        target === "home" ? { type: "GO_HOME" } : { type: "NAV_CLICKED", houseId: target },
      );
    },
    [target],
  );

  const setHovered = useCallback(
    (value: boolean) => {
      if (houseId === null) return;
      const store = useInteractionStore.getState();
      // Only clear what this link set: another house may have taken over meanwhile.
      if (value) store.setHovered(houseId);
      else if (store.hoveredHouseId === houseId) store.setHovered(null);
    },
    [houseId],
  );

  const setFocused = useCallback(
    (value: boolean) => {
      if (houseId === null) return;
      const store = useInteractionStore.getState();
      if (value) store.setFocused(houseId);
      else if (store.focusedHouseId === houseId) store.setFocused(null);
    },
    [houseId],
  );

  // A link that goes away while pointed at or focused sends no pointerleave or blur: clear its light.
  useEffect(() => {
    if (houseId === null) return undefined;
    return () => {
      const store = useInteractionStore.getState();
      if (store.hoveredHouseId === houseId) store.setHovered(null);
      if (store.focusedHouseId === houseId) store.setFocused(null);
    };
  }, [houseId]);

  return {
    highlighted,
    handlers: {
      onClick,
      onPointerEnter: () => setHovered(true),
      onPointerLeave: () => setHovered(false),
      onFocus: () => setFocused(true),
      onBlur: () => setFocused(false),
    },
  };
}
