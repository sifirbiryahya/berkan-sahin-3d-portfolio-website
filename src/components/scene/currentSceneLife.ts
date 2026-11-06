import { sceneLife, useSceneStore, type SceneLife } from "@/store/scene";

import { currentSimpleReason } from "./simpleDecision";

/**
 * Can the scene run, right now? Like `sceneLife`, plus one case the store cannot know: a scene that
 * was never asked for (an interior page opened directly) that will never run is "dead" already,
 * before the square has had a chance to find that out: no WebGL2, or simple mode (chosen, or
 * started by itself on a weak device), which never downloads the scene.
 */
export function currentSceneLife(): SceneLife {
  const state = useSceneStore.getState();
  if (state.status === "unloaded" && currentSimpleReason() !== null) return "dead";
  return sceneLife(state);
}
