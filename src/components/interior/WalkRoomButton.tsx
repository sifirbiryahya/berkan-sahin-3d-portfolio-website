"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { canOfferRoom } from "@/components/scene/sceneView";
import { Button } from "@/components/ui/Button";
import { ROOM_TEXT } from "@/config/interiorRooms";
import type { HouseId } from "@/config/routes";
import { cx } from "@/lib/cx";
import { probeWebgl2WhenIdle, webgl2Known } from "@/lib/webgl";
import { useRoomStore } from "@/store/room";
import { useSceneStore } from "@/store/scene";
import { useSettingsStore } from "@/store/settings";

import { focusMain } from "./roomActions";

function subscribe(onChange: () => void): () => void {
  const stopScene = useSceneStore.subscribe(onChange);
  const stopSettings = useSettingsStore.subscribe(onChange);
  return () => {
    stopScene();
    stopSettings();
  };
}

/**
 * "Odayı gez": shows the walkable room of the page's house instead of the page (docs/adr/0013).
 * Offered whenever the 3D scene can run (not in simple mode, not without WebGL2, not after it
 * failed). On a page that was opened directly the scene has never been loaded: the click is what
 * loads it (the loading screen shows meanwhile), so an interior page still never downloads the
 * scene on its own (docs/adr/0002). Never rendered on the server: the first paint of a page has no
 * such button, and nothing shifts when it appears: on a phone it stands in the free row over the
 * page, beside the sound and settings buttons, and scrolls away with it, so it never covers a line;
 * on a wide screen (and where the text is too large for that row) it floats over the bottom corner,
 * and the page keeps room for it at its end (`InteriorStage`). Whether
 * the browser can do 3D at all is found out at an idle moment, not while the page is starting
 * (stage 20); the button appears then.
 */
export function WalkRoomButton({ house }: { house: HouseId }) {
  const [known, setKnown] = useState(webgl2Known);
  useEffect(() => (known ? undefined : probeWebgl2WhenIdle(() => setKnown(true))), [known]);
  const available = useSyncExternalStore(
    subscribe,
    // A scene that was asked for already has settled the question: nothing left to try.
    () => (known || useSceneStore.getState().status !== "unloaded") && canOfferRoom(house),
    () => false,
  );
  if (!available) return null;

  return (
    <div
      className={cx(
        "pointer-events-none fixed right-[max(1rem,var(--safe-right))] bottom-[calc(var(--interior-bar-offset)+1rem)] z-(--z-sticky)",
        "min-[16rem]:max-lg:absolute min-[16rem]:max-lg:top-[calc(var(--safe-top)+0.625rem)] min-[16rem]:max-lg:right-auto min-[16rem]:max-lg:bottom-auto min-[16rem]:max-lg:left-[max(1rem,var(--safe-left))] sm:max-lg:left-8",
        "lg:bottom-6",
      )}
    >
      <Button
        variant="primary"
        size="md"
        className="pointer-events-auto shadow-lg"
        onClick={() => {
          useRoomStore.getState().dispatch({ type: "ROOM_OPENED", houseId: house });
          // The button goes away with the page view: keep the keyboard on the page.
          focusMain();
        }}
      >
        {ROOM_TEXT.walkRoom}
      </Button>
    </div>
  );
}
