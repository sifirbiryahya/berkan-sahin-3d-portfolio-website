import { roomFor } from "@/config/interiorRooms";
import type { HouseId } from "@/config/routes";
import { SCENE_ROUTE, type SceneView } from "@/config/scene";
import { houseForPath } from "@/store/navigation";
import type { RoomView } from "@/store/room";

import { currentSceneLife } from "./currentSceneLife";

export interface SceneViewInput {
  pathname: string;
  /** Simple mode (chosen, or started by itself): no 3D anywhere. */
  simple: boolean;
  roomView: RoomView;
  roomHouse: HouseId | null;
}

/**
 * What the persistent canvas shows for a page (docs/adr/0013): the square on "/", the walkable room
 * on the interior page whose room is open, nothing anywhere else. Simple mode shows nothing at all.
 * A room that is open for another house than the page's (the visitor followed a link in the menu)
 * is not shown: the page is the truth.
 */
export function sceneView({ pathname, simple, roomView, roomHouse }: SceneViewInput): SceneView {
  if (simple) return "hidden";
  if (pathname === SCENE_ROUTE) return "square";
  const onRoomPage =
    roomView === "room" && roomHouse !== null && houseForPath(pathname) === roomHouse;
  return onRoomPage ? "room" : "hidden";
}

/**
 * Can the room of a house be shown right now, without waiting? The house has one, and the scene is
 * up: loaded, rendering, not in simple mode. This is what the door needs: a visitor who walked in
 * gets the room only if it is there at once (a scene that is not up gets the page, as before).
 */
export function canShowRoom(houseId: HouseId | null): boolean {
  return roomFor(houseId) !== null && currentSceneLife() === "ready";
}

/**
 * Can the room of a house be offered ("Odayı gez")? The house has one and the scene can run: it is
 * up, still loading, or was never loaded (the page was opened directly; asking for the room then
 * loads it). Not in simple mode, without WebGL2 or after the scene failed.
 */
export function canOfferRoom(houseId: HouseId | null): boolean {
  return roomFor(houseId) !== null && currentSceneLife() !== "dead";
}
