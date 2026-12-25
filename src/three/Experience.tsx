import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from "react";
import type { Group } from "three";
import { useThree } from "@react-three/fiber";

import { roomFor } from "@/config/interiorRooms";
import { QUALITY, type QualityTier } from "@/config/quality";
import type { SceneView } from "@/config/scene";
import { useNavigationStore } from "@/store/navigation";
import { useRoomStore } from "@/store/room";
import { currentSettings } from "@/store/settings";

import { Animals } from "./animals/Animals";
import { Birds } from "./birds/Birds";
import { ActivityBridge } from "./life/ActivityBridge";
import { createSquareLife } from "./life/squareLife";
import { SquareLifeDriver } from "./life/SquareLifeDriver";
import { CameraRig } from "./camera/CameraRig";
import { Character } from "./character/Character";
import { QueuedMarker } from "./character/QueuedMarker";
import { TargetMarker } from "./character/TargetMarker";
import { DoorController, createDoorOpenings } from "./doors/DoorController";
import { DoorLight } from "./doors/DoorLight";
import { PointerInput } from "./input/PointerInput";
import { SquareKeyboardInput } from "./input/SquareKeyboardInput";
import { HouseHighlight } from "./interaction/HouseHighlight";
import { NavigationBridge } from "./interaction/NavigationBridge";
import { createInitialPlayerSim } from "./interaction/spawn";
import { useQualityPlan } from "./core/useQualityPlan";
import { LabelProjector } from "./labels/LabelProjector";
import { RideDriver } from "./rides/RideDriver";
import { RoomPrefetcher } from "./rooms/RoomPrefetcher";
import { RoomScene } from "./rooms/RoomScene";
import { TransitionDriver } from "./transition/TransitionDriver";
import { createTransitionState } from "./transition/state";
import { BalloonGameDriver } from "./games/BalloonGameDriver";
import { ArenaDriver } from "./vehicles/ArenaDriver";
import { BoatDriver } from "./vehicles/BoatDriver";
import { Atmosphere } from "./world/Atmosphere";
import { Boats } from "./world/Boats";
import { Clouds } from "./world/Clouds";
import { createDistrictState } from "./world/districtState";
import { Districts } from "./world/Districts";
import { Lighting } from "./world/Lighting";
import { NightLights } from "./world/NightLights";
import { SquareDetailVisibility } from "./world/SquareDetailVisibility";
import { SceneEnvironment } from "./world/SceneEnvironment";
import { Sea } from "./world/Sea";
import { Sky } from "./world/Sky";
import { createDayState, hourForSetting } from "./world/timeOfDay";
import { TimeOfDayDriver } from "./world/TimeOfDayDriver";
import { usePostProcessingEnabled } from "./world/usePostProcessingEnabled";
import { useResourceTier } from "./world/useResourceTier";
import { useWorldResources } from "./world/useWorldResources";
import { WorldMotion } from "./world/WorldMotion";

// Development tools: the import sits behind a build-time constant, so production drops the chunk.
const DevTools: ComponentType<{ tier: QualityTier }> | null =
  process.env.NODE_ENV !== "production" ? lazy(() => import("./dev/DevTools")) : null;

/** In place of the effects when their chunk cannot be had (offline): the scene goes on without. */
const NoPostFX = (): null => null;

// Bloom and vignette (high tier only): their own chunk, requested only when they will run. A tier
// changed to while offline must leave the scene standing, so a failed download is not an error.
const PostFX = lazy(() => import("./world/PostFX").catch(() => ({ default: NoPostFX })));

export interface ExperienceProps {
  tier: QualityTier;
  /**
   * What the canvas shows. Only on the square does the composer run: elsewhere the canvas is paused
   * or shows a room, so the composer's render targets (~100 MB at a laptop size, docs/adr/0011) are
   * released and built again on return.
   */
  view: SceneView;
}

/**
 * Everything on the canvas: the town square (atmosphere, lights, sky, sea, the built world, the
 * player and the camera) and, while the visitor walks a house interior, that room (docs/adr/0013).
 *
 * The square is never unmounted for a room. It is hidden (one group, so nothing of it is drawn and
 * its lights do not shine into the room) and its camera steps aside; its world, its player and the
 * bridge to the navigation machine stay as they are, so the way back out of the house is exactly
 * the exit it always was and nothing has to be built again.
 */
export function Experience({ tier, view }: ExperienceProps) {
  // The world is built for `buildTier`: the first tier, or the visitor's locked tier once they chose one
  // (then a change downloads that tier's files, rebuilds it in the background and swaps it in;
  // docs/adr/0011, addendum).
  const { locked } = useQualityPlan();
  const buildTier = useResourceTier(tier, locked);
  const { world, materials, models } = useWorldResources(buildTier, tier);
  const getState = useThree((state) => state.get);
  // The room on the screen, if any (the page decides: `view`; the room machine says which house).
  const roomHouse = useRoomStore((state) => state.houseId);
  const room = view === "room" ? roomFor(roomHouse) : null;
  const squareShown = room === null;
  // The shadow map is drawn once: a new world (other foliage) needs a new one, and so does the
  // square when it is shown again (a room drew its own shadow meanwhile).
  useEffect(() => {
    if (squareShown) getState().gl.shadowMap.needsUpdate = true;
  }, [world, getState, squareShown]);
  // The player lives as long as this component: one plain object, stepped by the frame loop. It
  // starts in the middle of the plaza, or at the door of the house the visitor came back from.
  const [sim] = useState(() => {
    const { lastHouseId, phase } = useNavigationStore.getState();
    return createInitialPlayerSim(lastHouseId, phase === "exiting");
  });
  const [transition] = useState(createTransitionState);
  const [openings] = useState(createDoorOpenings);
  // Seats, apparatus and animals of the square and the park, and what the character does with them (stages 11, 12C).
  const [life] = useState(createSquareLife);
  const [districts] = useState(createDistrictState);
  // The time of day, read by the lights, sky, sea and fog every frame; it starts at the look the
  // visitor's setting asks for (the local clock by default), so the first frame is already right.
  // The square's group: a room draws it once into the view out of its window (docs/adr/0017).
  const squareGroup = useRef<Group>(null);
  const [day] = useState(() =>
    createDayState(hourForSetting(currentSettings().timeOfDay, new Date())),
  );
  const postFx = usePostProcessingEnabled(tier) && view === "square";
  // The tier this view was opened with: effects that a later rise brings come in slowly.
  const [opened, setOpened] = useState({ view, tier });
  if (opened.view !== view) setOpened({ view, tier });

  return (
    <>
      <TransitionDriver state={transition} />
      <CameraRig sim={sim} transition={transition} enabled={squareShown} />
      <PointerInput sim={sim} life={life} enabled={squareShown} />
      <SquareKeyboardInput sim={sim} life={life} enabled={squareShown} />
      <NavigationBridge sim={sim} squareShown={squareShown} />
      <TimeOfDayDriver day={day} materials={materials} squareShown={squareShown} />
      <Atmosphere mode={squareShown ? "square" : "room"} day={day} />
      <SceneEnvironment day={day} buildTier={buildTier} mode={squareShown ? "square" : "room"} />
      <group ref={squareGroup} visible={squareShown}>
        <Lighting tier={tier} day={day} sim={sim} />
        <Sky day={day} />
        <Sea tier={tier} day={day} />
        <Clouds tier={buildTier} materials={materials} />
        {/* The shared geometry and materials belong to useWorldResources, not to this element. */}
        <primitive object={world} dispose={null} />
        <Districts
          world={world}
          materials={materials}
          buildTier={buildTier}
          state={districts}
          foliageScale={QUALITY[buildTier].foliageScale}
        />
        <SquareDetailVisibility
          world={world}
          active={squareShown}
          detailReach={QUALITY[buildTier].detailReach}
        />
        <HouseHighlight world={world} />
        <DoorController world={world} sim={sim} openings={openings} />
        <DoorLight openings={openings} />
        <LabelProjector world={world} sim={sim} districts={districts} enabled={squareShown} />
        <Boats world={world} />
        <WorldMotion world={world} districts={districts} active={squareShown} />
        <NightLights day={day} tier={buildTier} active={squareShown} />
        <SquareLifeDriver
          life={life}
          sim={sim}
          world={world}
          districts={districts}
          active={squareShown}
        />
        <BoatDriver
          life={life}
          sim={sim}
          materials={materials}
          models={models}
          districts={districts}
          active={squareShown}
        />
        <ArenaDriver life={life} sim={sim} districts={districts} active={squareShown} />
        <BalloonGameDriver life={life} sim={sim} districts={districts} active={squareShown} />
        <RideDriver life={life} sim={sim} districts={districts} active={squareShown} />
        <ActivityBridge sim={sim} life={life} active={squareShown} />
        <Animals
          materials={materials}
          tier={buildTier}
          sim={sim}
          life={life}
          active={squareShown}
        />
        <Birds tier={buildTier} sim={sim} day={day} active={squareShown} />
        <Character sim={sim} materials={materials} current={squareShown} day={day} />
        <TargetMarker sim={sim} />
        <QueuedMarker />
      </group>
      {room !== null ? (
        // A new visit of a room is a new scene: the character appears on the threshold again.
        <Suspense fallback={null}>
          <RoomScene
            key={room.id}
            room={room}
            tier={tier}
            modelTier={buildTier}
            materials={materials}
            square={squareGroup}
            day={day}
          />
        </Suspense>
      ) : null}
      <RoomPrefetcher materials={materials} modelTier={buildTier} />
      {postFx ? (
        <Suspense fallback={null}>
          <PostFX materials={materials} eased={opened.tier !== tier} />
        </Suspense>
      ) : null}
      {DevTools ? (
        <Suspense fallback={null}>
          <DevTools tier={tier} />
        </Suspense>
      ) : null}
    </>
  );
}
