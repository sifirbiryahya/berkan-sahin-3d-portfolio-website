import { useThree } from "@react-three/fiber";
import { useEffect } from "react";

import { isTouchLike } from "../input/tap";
import type { ZoomControl } from "./zoomControl";

/**
 * Feeds a zoom control from the canvas: the wheel and a two-finger pinch (docs/adr/0012). Only
 * while `enabled`: the square's camera and a room's camera are both mounted when the visitor is in a
 * room (docs/adr/0013), and only the one on the screen may listen.
 */
export function useZoomGestures(control: ZoomControl, enabled: boolean): void {
  const gl = useThree((state) => state.gl);

  useEffect(() => {
    if (!enabled) return undefined;
    const canvas = gl.domElement;
    const controller = new AbortController();
    const { signal } = controller;
    canvas.addEventListener(
      "wheel",
      (event: WheelEvent) => {
        // Ctrl + wheel (and a trackpad pinch) is the browser's page zoom: leave it alone.
        if (event.ctrlKey) return;
        event.preventDefault();
        control.wheel(event.deltaY, event.deltaMode);
      },
      { passive: false, signal },
    );
    // Two fingers pinch. (The mouse does not take part; the pointer input handles taps and clicks.)
    canvas.addEventListener(
      "pointerdown",
      (event: PointerEvent) => {
        if (isTouchLike(event.pointerType))
          control.pointerDown(event.pointerId, event.clientX, event.clientY, event.isPrimary);
      },
      { signal },
    );
    canvas.addEventListener(
      "pointermove",
      (event: PointerEvent) => {
        if (isTouchLike(event.pointerType))
          control.pointerMove(event.pointerId, event.clientX, event.clientY);
      },
      { signal },
    );
    const lift = (event: PointerEvent) => control.pointerUp(event.pointerId);
    canvas.addEventListener("pointerup", lift, { signal });
    canvas.addEventListener("pointercancel", lift, { signal });
    // The window lost the fingers (a tab switch, a system gesture): no pinch survives that.
    const forgetFingers = () => control.reset();
    window.addEventListener("blur", forgetFingers, { signal });
    document.addEventListener("visibilitychange", forgetFingers, { signal });
    return () => {
      controller.abort();
      control.reset();
    };
  }, [gl, control, enabled]);
}
