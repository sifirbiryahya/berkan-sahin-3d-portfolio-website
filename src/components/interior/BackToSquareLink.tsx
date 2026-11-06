"use client";

import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";

import { preloadScene } from "@/components/scene/SceneLoader";
import { currentSceneLife } from "@/components/scene/currentSceneLife";
import { backLinkAction } from "@/components/scene/linkIntercept";
import { ROUTES } from "@/config/routes";
import { prefersReducedMotion } from "@/lib/reducedMotion";
import { useNavigationStore } from "@/store/navigation";
import { useSceneStore } from "@/store/scene";

/**
 * "Meydana Dön": a real link to "/", which does the exit sequence instead when the 3D scene can run
 * (docs/adr/0010). A plain click asks the machine to start it and begins downloading the scene
 * (only now: an interior page never fetches it on its own, docs/adr/0002). A second click while it
 * runs does nothing. A modifier key, a browser without WebGL2 and a failed scene get the plain link.
 */
export function BackToSquareLink({
  className,
  children,
}: Readonly<{ className?: string; children: ReactNode }>) {
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    const navigation = useNavigationStore.getState();
    const { status } = useSceneStore.getState();
    // The scene has never been asked for on this page: find out now whether it ever could run.
    const effective =
      currentSceneLife() === "dead" && status === "unloaded" ? "unsupported" : status;
    const action = backLinkAction(event, effective, navigation.phase, navigation.sequence !== null);
    if (action === "follow") return;
    event.preventDefault();
    if (action === "swallow") return;
    preloadScene();
    navigation.dispatch({ type: "BACK", atMs: performance.now(), reduced: prefersReducedMotion() });
  };

  return (
    // prefetch off: the square will pull in the 3D scene bundle (docs/PLAN.md, 0C).
    <Link href={ROUTES.square} prefetch={false} className={className} onClick={onClick}>
      {children}
    </Link>
  );
}
