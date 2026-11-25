import { ROOM_MODEL_IDS } from "@/config/roomModels";
import type { RoomId } from "@/config/rooms";
import type { QualityTier } from "@/config/quality";

import { loadModelSet } from "../models/modelCache";
import type { ModelSet } from "../models/modelSet";

/**
 * The furniture models of a room (docs/adr/0022) for a quality tier: one load per room and tier,
 * shared by the prefetch while the character walks to the door and the scene that shows the room
 * (`loadModelSet` caches the promise, and its status lets React's `use` return at once). Never
 * rejects: models that did not load are missing from the set and the room draws stand-ins. The
 * room build that uses the set holds it and frees it with the build (`roomBuildCache`).
 */
export function loadRoomModels(room: RoomId, tier: QualityTier): Promise<ModelSet> {
  return loadModelSet(ROOM_MODEL_IDS[room], undefined, tier);
}
