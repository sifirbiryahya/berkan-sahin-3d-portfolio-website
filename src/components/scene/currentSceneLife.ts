import { webgl2Supported } from "@/lib/webgl";
import { sceneLife, useSceneStore, type SceneLife } from "@/store/scene";

/**
 * Can the scene run, right now? Like `sceneLife`, plus one case the store cannot know: a scene that
 * was never asked for (an interior page opened directly) in a browser without WebGL2 will never
 * run, so it is "dead" already, before the square has had a chance to find that out.
 */
export function currentSceneLife(): SceneLife {
  const state = useSceneStore.getState();
  if (state.status === "unloaded" && !webgl2Supported()) return "dead";
  return sceneLife(state);
}
