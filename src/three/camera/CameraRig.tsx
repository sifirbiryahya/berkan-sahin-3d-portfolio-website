import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";

import { CAMERA } from "@/config/camera";
import { WALK_BOUNDS, type WalkBounds } from "@/config/navigation";
import { districtAt } from "@/config/districts";
import { BALLOON_CAMERA } from "@/config/lunapark/balloonStall";
import { RIDES } from "@/config/lunapark/rides";
import { SEA_AREA } from "@/config/pier";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import { VEHICLES } from "@/config/vehicles";
import type { Vec3 } from "@/lib/geometry";

import { getProbe, publishFraming, publishZoom, type SceneProbe } from "../core/probe";
import type { PlayerSim } from "../character/playerSim";
import { useReducedMotion } from "../core/useReducedMotion";
import { DOLLY_GOALS, type TransitionState } from "../transition/state";
import { canopyRaiseDeg, tiltRaisedLook } from "./canopyView";
import {
  closeUpCap,
  closeUpLookNearerM,
  closeUpScale,
  createCloseUp,
  setCloseUp,
  stationView,
  stepCloseUp,
  stepLookNearer,
} from "./closeUp";
import { fitScaleForAspect } from "./framing";
import { gamePose, mixPose } from "./gameView";
import { setReferenceEye } from "./referenceEye";
import {
  applyDolly,
  aspectOrPrevious,
  clampFollowTarget,
  damp,
  elevationForDistance,
  writeRigPose,
  type RigPose,
} from "./rigMath";
import { useZoomGestures } from "./useZoomGestures";
import { ZoomControl } from "./zoomControl";

// Module-level temporaries: nothing is allocated per frame.
const pose: RigPose = {
  position: { x: 0, y: 0, z: 0 },
  lookAt: { x: 0, y: 0, z: 0 },
};
/** The balloon game's view. */
const game: RigPose = {
  position: { x: 0, y: 0, z: 0 },
  lookAt: { x: 0, y: 0, z: 0 },
};
const clamped = { x: 0, z: 0 };
/** Where the camera follows a rider sideways (a share of its way from the boarding point). */
const rideAnchor = { x: 0, z: 0 };
const focus: Vec3 = { x: 0, y: 0, z: 0 };

/** While a boat is driven the camera may follow it over the whole sea: the sea and the land together. */
const DRIVE_BOUNDS: WalkBounds = {
  minX: Math.min(WALK_BOUNDS.minX, SEA_AREA.minX),
  maxX: Math.max(WALK_BOUNDS.maxX, SEA_AREA.maxX),
  minZ: Math.min(WALK_BOUNDS.minZ, SEA_AREA.minZ),
  maxZ: Math.max(WALK_BOUNDS.maxZ, SEA_AREA.maxZ),
};

/**
 * The follow camera: a fixed angle behind and above the character, a zoom (wheel or pinch) between
 * limits and smoothing that does not depend on the frame rate. The point it follows is the
 * character's position, kept inside the walkable bounds and smoothed once (position, zoom and the
 * screen's aspect ratio, then the pose is computed from them directly; smoothing the finished pose
 * again would only add lag). Under reduced motion it follows rigidly instead of smoothing.
 *
 * The orbit distance is the zoom times the fit scale of the screen (`framing.ts`): a tall phone
 * screen sees little sideways, so the camera backs off until all four houses are in the picture.
 * The aspect is smoothed too, so turning a phone between portrait and landscape glides. While the
 * character drives, is on the pier or works out at a station (or walks from one station to the next) that scale is capped
 * (`CAMERA.closeUp`, `closeUp.ts`), so neither the boat nor an exercise is a speck on a phone; the
 * cap is blended in and out, and the districts' visibility limits read the same scale.
 *
 * Driving a vehicle the camera takes its own distance, angle and look (`CAMERA.vehicle`), eased (at
 * once under reduced motion), to show the way ahead; it comes back when the character gets off. Where
 * a roof of the fun fair would hide the walking character it rises over it (`canopyView.ts`). In the boat
 * (stage 12E) the point it follows may lie anywhere on the sea (`DRIVE_BOUNDS`).
 *
 * It runs after the character's frame callback (`FRAME_PRIORITY`), so it always sees this frame's
 * position: without that the camera would trail by one frame and jitter while walking.
 */
export function CameraRig({
  sim,
  transition,
  enabled = true,
}: {
  sim: PlayerSim;
  transition: TransitionState;
  /** False while a walkable room is shown: the rig then neither moves the camera nor listens. */
  enabled?: boolean;
}) {
  const reducedMotion = useReducedMotion();
  // The zoom goal lives here for the wheel and the pinch alike (one state, one set of limits).
  const [control] = useState(() => new ZoomControl());
  const zoom = useRef<number>(CAMERA.distance.default);
  /** How much further the camera is from the character than the zoom says (driving a vehicle). */
  const extra = useRef(0);
  /** How high the camera's focus is over the ground (riding a ride lifts it with the rider). */
  const lift = useRef(0);
  /** How many degrees lower (or higher) than the zoom's elevation the camera is (a ride may ask for its own). */
  const elevationShift = useRef(0);
  /** How much nearer the camera looks (a vehicle seen from above). */
  const lookNearer = useRef(0);
  /** The share of the look to the side that is left (a vehicle seen from above has none). */
  const lookAside = useRef(1);
  /** How many degrees the camera has risen over a roof of the fun fair. */
  const canopy = useRef(0);
  /** How far the camera has gone over to the balloon game's view, 0..1. */
  const gameShare = useRef(0);
  /** The closer camera of a narrow screen: how far it is blended in and the cap it goes to. */
  const [closeUp] = useState(createCloseUp);
  /** The station's view is in use (also on the walk from one station to the next, `stationView`). */
  const atStation = useRef(false);
  const aspect = useRef(CAMERA.referenceAspect);
  const followX = useRef(sim.follower.x);
  const followZ = useRef(sim.follower.z);
  const placed = useRef(false);
  const placeVersion = useRef(sim.placeVersion);
  const probe = useRef<SceneProbe | null>(null);

  useZoomGestures(control, enabled);
  useEffect(() => {
    probe.current = getProbe();
    return () => {
      probe.current = null;
      setCloseUp(createCloseUp());
    };
  }, []);

  useFrame(({ camera, size }, delta) => {
    // A room is on the screen: its own rig moves the camera (docs/adr/0013).
    if (!enabled) return;
    const dt = Math.min(delta, MAX_FRAME_DT_S);
    // The character jumped (back at a door, or a skipped walk): the camera goes with it at once.
    const jumped = placeVersion.current !== sim.placeVersion;
    placeVersion.current = sim.placeVersion;
    const snap = reducedMotion || !placed.current;
    zoom.current = snap
      ? control.goal
      : damp(zoom.current, control.goal, CAMERA.smoothing.zoom, dt);
    // A collapsed canvas (0 x 0) keeps the last good aspect: dividing by it would poison the rig.
    const screenAspect = aspectOrPrevious(size.width, size.height, aspect.current);
    aspect.current = snap
      ? screenAspect
      : damp(aspect.current, screenAspect, CAMERA.smoothing.aspect, dt);

    const { activity } = sim;
    const sailing = activity.kind === "driving" && activity.vehicleId === "boat";
    // On the ride (not yet while it waits on the platform for its slot).
    const riding = activity.kind === "riding" && activity.phase !== "waiting";
    const rideView =
      activity.kind === "riding" && riding ? CAMERA.ride.byRide[activity.rideId] : null;
    // Driving or riding a ride of the fun fair: the camera backs off (or comes closer) a little.
    const vehicleView =
      activity.kind === "driving" ? CAMERA.vehicle.byVehicle[activity.vehicleId] : null;
    const view = vehicleView ?? rideView;
    const extraGoal = view ? Math.max(view.extraDistanceM, CAMERA.closestM - zoom.current) : 0;
    const extraRate = riding ? CAMERA.ride.smoothing : CAMERA.vehicle.smoothing;
    extra.current = snap ? extraGoal : damp(extra.current, extraGoal, extraRate, dt);
    // A ride or vehicle with its own elevation (the carousel, whose canopy hides the rider): ease towards it.
    const baseElevation = elevationForDistance(zoom.current + extra.current, aspect.current);
    const shiftGoal = view?.elevationDeg === undefined ? 0 : view.elevationDeg - baseElevation;
    elevationShift.current = snap
      ? shiftGoal
      : damp(elevationShift.current, shiftGoal, CAMERA.ride.smoothing, dt);
    // A rider lifted high (the top of the wheel): the camera's focus rises with it, by a share of the height.
    const liftGoal = rideView && sim.mount ? sim.mount.position.y * rideView.liftShare : 0;
    lift.current = snap ? liftGoal : damp(lift.current, liftGoal, CAMERA.ride.smoothing, dt);
    const nearerGoal = vehicleView?.lookNearerM ?? 0;
    lookNearer.current = snap
      ? nearerGoal
      : damp(lookNearer.current, nearerGoal, CAMERA.vehicle.smoothing, dt);
    const asideGoal = vehicleView?.lookAsideShare ?? 1;
    lookAside.current = snap
      ? asideGoal
      : damp(lookAside.current, asideGoal, CAMERA.vehicle.smoothing, dt);
    // A rider is followed sideways by only a share of its way from the boarding point.
    if (activity.kind === "riding" && rideView) {
      const { boarding } = RIDES[activity.rideId];
      const share = rideView.followShare;
      rideAnchor.x = boarding.x + (sim.follower.x - boarding.x) * share;
      rideAnchor.z = boarding.z + (sim.follower.z - boarding.z) * share;
    } else if (activity.kind === "driving" && vehicleView) {
      const middle = VEHICLES[activity.vehicleId].groundMiddle ?? sim.follower;
      const share = vehicleView.followShare;
      rideAnchor.x = middle.x + (sim.follower.x - middle.x) * share;
      rideAnchor.z = middle.z + (sim.follower.z - middle.z) * share;
    } else {
      rideAnchor.x = sim.follower.x;
      rideAnchor.z = sim.follower.z;
    }
    clampFollowTarget(
      rideAnchor,
      sailing ? DRIVE_BOUNDS : WALK_BOUNDS,
      CAMERA.followBoundsInsetM,
      clamped,
    );
    if (snap || jumped) {
      followX.current = clamped.x;
      followZ.current = clamped.z;
      placed.current = true;
    } else {
      followX.current = damp(followX.current, clamped.x, CAMERA.smoothing.follow, dt);
      followZ.current = damp(followZ.current, clamped.z, CAMERA.smoothing.follow, dt);
    }

    focus.x = followX.current;
    focus.y = lift.current;
    focus.z = followZ.current;
    atStation.current = stationView(activity, atStation.current);
    const cap = closeUpCap(activity, districtAt(sim.follower)?.id ?? null, atStation.current);
    stepCloseUp(closeUp, cap, dt, snap);
    stepLookNearer(closeUp, atStation.current, dt, snap);
    setCloseUp(closeUp);
    const screenFit = fitScaleForAspect(aspect.current);
    const fitScale = closeUpScale(screenFit, closeUp);
    const orbitZoom = zoom.current + extra.current;
    const orbitM = orbitZoom * fitScale;
    const elevationDeg = elevationForDistance(orbitZoom, aspect.current) + elevationShift.current;
    const canopyGoal = canopyRaiseDeg(activity.kind, sim.follower, elevationDeg, orbitM);
    canopy.current =
      snap || jumped ? canopyGoal : damp(canopy.current, canopyGoal, CAMERA.canopy.smoothing, dt);
    writeRigPose(
      focus,
      orbitZoom,
      aspect.current,
      pose,
      fitScale,
      elevationShift.current + canopy.current,
    );
    pose.lookAt.x = focus.x + (pose.lookAt.x - focus.x) * lookAside.current;
    pose.lookAt.z += closeUpLookNearerM(screenFit, closeUp) + lookNearer.current;
    tiltRaisedLook(focus, pose.lookAt, orbitM, elevationDeg, canopy.current);
    setReferenceEye(focus, pose.position, fitScale);
    // The door transition: swing in towards the door of the house being entered or left.
    if (transition.dolly > 0 && transition.houseId !== null) {
      applyDolly(pose, transition.dolly, DOLLY_GOALS[transition.houseId]);
    }
    // At the balloon stall: over to the game's own view of the board (and back again).
    const gameGoal = activity.kind === "playing" ? 1 : 0;
    // Taken elsewhere from the stall (the "Bölgeler" list): no sweep of the view across the square.
    gameShare.current =
      snap || (jumped && gameGoal === 0)
        ? gameGoal
        : damp(gameShare.current, gameGoal, BALLOON_CAMERA.smoothing, dt);
    if (gameShare.current > 0) mixPose(pose, gamePose(aspect.current, game), gameShare.current);
    camera.position.set(pose.position.x, pose.position.y, pose.position.z);
    camera.lookAt(pose.lookAt.x, pose.lookAt.y, pose.lookAt.z);
    if (probe.current) {
      publishZoom(probe.current, zoom.current);
      publishFraming(probe.current, aspect.current, fitScale, zoom.current * fitScale);
    }
  }, FRAME_PRIORITY.camera);

  return null;
}
