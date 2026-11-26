import { use, useEffect, useMemo, useState, type RefObject } from "react";
import { Vector3, type Group } from "three";

import { ROOM_CHARACTER, type WalkableRoom } from "@/config/interiorRooms";
import type { QualityTier } from "@/config/quality";
import { degToRad, pointAhead, type Vec3 } from "@/lib/geometry";

import { projectorLens } from "../builders/parts/room/cvProps";
import { ROOM_ANCHORS } from "../builders/parts/room/kit";
import { createRoomLook } from "../camera/fpsMath";
import { RoomFpsCameraRig } from "../camera/RoomFpsCameraRig";
import { Character } from "../character/Character";
import { createPlayerSim, setPlayerHidden } from "../character/playerSim";
import { TargetMarker } from "../character/TargetMarker";
import { FeedKeyboardInput } from "../input/FeedKeyboardInput";
import { RoomKeyboardInput } from "../input/RoomKeyboardInput";
import { RoomPointerInput } from "../input/RoomPointerInput";
import type { MaterialSet } from "../materials/createMaterialSet";
import { FeedScreen } from "./FeedScreen";
import { createFeedView } from "./feedScroll";
import { ProjectionScreen } from "./ProjectionScreen";
import { RoomBridge } from "./RoomBridge";
import { WORLD_BUILD_UNCLAIMED_TTL_MS } from "@/config/scene";
import { acquireRoomBuild } from "./roomBuildCache";
import { getRoomGrid } from "./roomGrid";
import { RoomLighting } from "./RoomLighting";
import { loadRoomModels } from "./roomModels";
import { RoomReadySignal } from "./RoomReadySignal";
import { useRoomProjection } from "./screenContent";
import { walkPreset } from "./walkPreset";
import { WindowView } from "./WindowView";
import type { DayState } from "../world/timeOfDay";

export interface RoomSceneProps {
  room: WalkableRoom;
  /** The tier in force right now: lights, screens and the window view follow it. */
  tier: QualityTier;
  /**
   * The tier the furniture is loaded for: the tier the world was built for (`useResourceTier`), not
   * the live one, so a frame-rate step inside the room never loads the furniture again.
   */
  modelTier: QualityTier;
  /** The shared material set of the scene: the room and its character draw with it. */
  materials: MaterialSet;
  /** The square's group and its time of day: the window shows the real square outside. */
  square: RefObject<Group | null>;
  day: DayState;
}

/**
 * A house interior the visitor walks in (docs/adr/0013), seen in the first person (docs/adr/0014):
 * the room built from its preset (the same builder that makes the page backdrops, closed by a front
 * wall), its light, its projection, and the same character as on the square, hidden: the camera is
 * its eyes. The keys walk, a drag looks around, a click or a tap walks a route. It is mounted while
 * the room is on the screen and owns nothing but the character and where it looks: the room's
 * geometry belongs to `roomBuildCache`, the materials to the world resources.
 */
export function RoomScene({ room, tier, modelTier, materials, square, day }: RoomSceneProps) {
  // The furniture of the room: loaded by the prefetch already, or now (this suspends meanwhile).
  const models = use(loadRoomModels(room.presetId, modelTier));
  const build = useMemo(
    () => acquireRoomBuild(room, materials, WORLD_BUILD_UNCLAIMED_TTL_MS, models),
    [room, materials, models],
  );
  // Frees the build one tick after the last release (cancelled when it is retained again).
  useEffect(() => build.retain(), [build]);
  const preset = useMemo(() => walkPreset(room), [room]);
  const grid = useMemo(() => getRoomGrid(room), [room]);
  // The lanterns and candles of the room, the ones nearest the middle first.
  const lamps = useMemo((): Vec3[] => {
    const found: Vec3[] = [];
    const at = new Vector3();
    build.group.updateMatrixWorld(true);
    build.group.traverse((object) => {
      if (object.name !== ROOM_ANCHORS.lamp) return;
      object.getWorldPosition(at);
      found.push({ x: at.x, y: at.y, z: at.z });
    });
    return found.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  }, [build]);
  // The projection: what it shows, and where the projector that throws it has its lens.
  const projection = useRoomProjection(room.id);
  // The feed's scroll for this visit, shared by the picture and the pointer (posts room only).
  const [feedView] = useState(createFeedView);
  const feed = projection?.kind === "feed" ? projection.feed : null;
  const lens = useMemo((): Vec3 | null => {
    const projector = preset.items.find((item) => item.kind === "projector");
    if (projector?.kind !== "projector") return null;
    const local = projectorLens(projector);
    const { x, z, yawDeg } = projector.place;
    return pointAhead({ x, y: local.y, z }, yawDeg, local.z);
  }, [preset]);
  // The visitor's character for this visit of the room: it appears on the threshold, out of sight
  // (the camera is its eyes), looking the way it walks in.
  const [sim] = useState(() => {
    const created = createPlayerSim({ x: room.entry.x, y: 0, z: room.entry.z }, room.entry.yawDeg);
    setPlayerHidden(created, true);
    return created;
  });
  const [look] = useState(() => createRoomLook(degToRad(room.entry.yawDeg), sim.moveVersion));

  return (
    <>
      {/* The geometry belongs to the room build cache, not to this element. */}
      <primitive object={build.group} dispose={null} />
      <RoomLighting preset={preset} tier={tier} lamps={lamps} />
      <WindowView group={build.group} houseId={room.id} square={square} day={day} tier={tier} />
      {room.screen !== null && projection?.kind === "document" ? (
        <ProjectionScreen
          screen={room.screen}
          projection={projection.doc}
          tier={tier}
          lens={lens}
        />
      ) : null}
      {room.screen !== null && projection?.kind === "feed" ? (
        <FeedScreen
          screen={room.screen}
          feed={projection.feed}
          tier={tier}
          lens={lens}
          view={feedView}
        />
      ) : null}
      <Character
        sim={sim}
        materials={materials}
        scale={ROOM_CHARACTER.scale}
        motion={ROOM_CHARACTER.motion}
        beacon={false}
      />
      <TargetMarker sim={sim} />
      <RoomFpsCameraRig sim={sim} room={room} look={look} />
      <RoomKeyboardInput sim={sim} grid={grid} look={look} />
      <RoomPointerInput
        sim={sim}
        room={room}
        grid={grid}
        look={look}
        feed={feed === null ? null : feedView}
      />
      {feed !== null ? <FeedKeyboardInput /> : null}
      <RoomBridge sim={sim} room={room} grid={grid} />
      <RoomReadySignal />
    </>
  );
}
