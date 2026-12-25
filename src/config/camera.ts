import { CAROUSEL } from "./lunapark/carousel";
import { COASTER, COASTER_LINE } from "./lunapark/coaster";
import type { RideId } from "./lunapark/names";
import { FAIR_PLACES } from "./lunapark/places";
import type { VehicleId } from "./vehicleTypes";

/** How the camera follows one ride (`CAMERA.ride`). */
export interface RideCameraSpec {
  liftShare: number;
  followShare: number;
  extraDistanceM: number;
  /** Elevation over the ground while riding (degrees); absent: the zoom decides, as when walking. */
  elevationDeg?: number;
}

/**
 * The camera of every ride. Typed as a whole `Record<RideId, RideCameraSpec>` (not cast to it): a new
 * ride without an entry, or an entry with an unknown field, does not compile, and `elevationDeg`
 * stays readable on any ride.
 */
const RIDE_CAMERA: Record<RideId, RideCameraSpec> = {
  wheel: { liftShare: 0.7, followShare: 0.3, extraDistanceM: 2 },
  carousel: { liftShare: 0, followShare: 0.3, extraDistanceM: -9, elevationDeg: 13 },
  ship: { liftShare: 0, followShare: 0, extraDistanceM: 8 },
  coaster: { liftShare: 0.85, followShare: 1, extraDistanceM: -5 },
};

/** How the camera follows one vehicle (`CAMERA.vehicle`). */
export interface VehicleCameraSpec {
  /** Added to the zoom distance. */
  extraDistanceM: number;
  /** The share of the vehicle's way from the middle of its ground (`VehicleSpec.groundMiddle`) the camera goes along. */
  followShare: number;
  /** Elevation over the ground while driving (degrees); absent: the zoom decides, as when walking. */
  elevationDeg?: number;
  /** The camera looks this much nearer than when walking (metres on the ground, towards itself). */
  lookNearerM: number;
  /** The share of the walking camera's look to the side (`lookAtOffset.x`): 0 looks straight ahead. */
  lookAsideShare: number;
}

/**
 * The boat is seen from afar like a walker. The bumper cars are seen from above, the camera staying
 * near the middle of the arena: lower or farther back the swinging ship south of it stood in the way,
 * and from here the whole floor and every rival is in view.
 */
const VEHICLE_CAMERA: Record<VehicleId, VehicleCameraSpec> = {
  boat: { extraDistanceM: 6, followShare: 1, lookNearerM: 0, lookAsideShare: 1 },
  bumper: {
    extraDistanceM: -4.5,
    followShare: 0.45,
    elevationDeg: 53,
    lookNearerM: 15,
    lookAsideShare: 0,
  },
};

/**
 * A disc over a building of the fun fair for `CAMERA.canopy.roofs`: the middle of the place
 * (`FAIR_PLACES`), as far round it as given and as high as the line of sight must pass. The radius
 * plus `canopy.fadeM` stays within half the building's width plus the walker's radius, so the camera
 * is level again for whoever walks past its side.
 */
function overFairPlace(id: string, radiusM: number, clearM: number) {
  const place = FAIR_PLACES.find((candidate) => candidate.id === id);
  if (!place) throw new Error(`The fun fair has no place "${id}".`);
  return { x: place.x, z: place.z, radiusM, clearM };
}

/** The bow of the roller coaster's track along the promenade as discs (`COASTER.northBow`). */
function overCoasterBow() {
  const { toZ, fromM, everyPoints, radiusM, clearanceM } = COASTER.northBow;
  return COASTER_LINE.points
    .filter((point, index) => index % everyPoints === 0 && point.z < toZ && point.y > fromM)
    .map(({ x, y, z }) => ({ x, z, radiusM, clearM: y + clearanceM }));
}

/**
 * The follow camera of the town square (docs/design/01: the character seen from behind and above,
 * a fixed angle, limited zoom, no rotation). Plain data; `src/three/camera` turns it into a rig.
 * Distances are metres, angles degrees.
 */
export const CAMERA = {
  /** Vertical field of view. */
  fovDeg: 48,
  near: 1,
  far: 900,
  /** 0 = directly behind the character, looking north (-z). The angle is fixed (no rotation). */
  azimuthDeg: 0,
  /**
   * Orbit distance from the target. The wheel and a pinch zoom between `min` and `max`. `default`
   * is the distance at which all four houses just fit a 16:9 screen (docs/adr/0012); the camera
   * actually orbits at the zoom times the `fit` scale of the screen it runs on.
   */
  distance: { default: 23.5, min: 12, max: 40 },
  /** However far a visitor zooms in, a ride or a vehicle brings the camera no closer than this. */
  closestM: 8,
  /**
   * A tall phone zoomed out sees the whole world from up to 186 m. From an orbit of `fromM` on (its
   * default zoom is 110 m, a tablet's farthest 96 m) nothing small is drawn, neither the square's
   * small props nor the districts' fine detail: a flower is less than a pixel there, and together
   * they took the low tier over its triangle budget (stage 18). Back `hysteresisM` closer.
   */
  wideView: { fromM: 125, hysteresisM: 8 },
  /** Elevation above the ground: lower when zoomed in, higher when zoomed out. */
  elevationDeg: { atMinDistance: 15, atMaxDistance: 26 },
  /** The camera looks at the target plus this offset (a little above and ahead of the feet). */
  lookAtOffset: { x: 4, y: 3, z: -16 },
  /**
   * Exponential smoothing rates (per second): higher = snappier. `aspect` smooths the screen shape
   * itself, so turning a phone between portrait and landscape glides instead of jumping.
   */
  smoothing: { follow: 6, zoom: 8, aspect: 7 },
  /** The followed point stays this far inside the walkable area's outline (nothing but lawn shows). */
  followBoundsInsetM: 2,
  /**
   * Driving a vehicle (stage 12E): the camera backs off to show the way ahead (`VEHICLE_CAMERA`), at
   * this smoothing rate (per second; it snaps under reduced motion).
   */
  vehicle: { smoothing: 3, byVehicle: VEHICLE_CAMERA },
  /**
   * Riding a fun-fair ride (stage 12F): the camera rises with the rider, its focus height following
   * `liftShare` of the rider's height (so a rider at the top of the wheel stays on the screen without
   * the ground leaving it), and backs off `extraDistanceM`; both ease at `smoothing` (per second) and
   * apply at once under reduced motion. Sideways the camera follows only `followShare` of the
   * rider's way from the boarding point: the ride moves on the screen, the view does not sway with
   * it. Per ride: the wheel lifts the camera with the rider and stays close (a rider at the top is
   * small enough); the ship swings the rider 6.5 m each way every few seconds, so the camera stays
   * put on its boarding point and the whole ship is in view; the
   * roller coaster's camera goes with the train all the way round. The carousel's canopy hides a rider on
   * its far side from a high camera, so the camera drops to `elevationDeg` over the ground (the
   * elevation otherwise follows the zoom, 15 to 26 degrees), eased like the other values. The value
   * is tuned on screenshots at 1440 and 390 px (stage 15A): the rider must stay in view all round.
   */
  ride: {
    smoothing: 3,
    byRide: RIDE_CAMERA,
  },
  /**
   * A closer camera on a narrow screen (stage 12F), while the character drives, rides or is on the
   * pier or works out at a gym station: the fit scale (4.66 on a 390 x 844 phone, which makes a boat
   * 30 to 40 px wide; about 60 px with the cap) is capped at `maxFitScale`, so the thing the visitor
   * steers stays in view. Wide screens (scale below the cap)
   * are untouched. The cap is blended in and out at `smoothing` (per second); under reduced motion
   * it applies at once. The visibility limits of the districts and of the square's detail read the
   * same capped scale (`closeUp.ts`).
   */
  closeUp: {
    maxFitScale: 2.2,
    /**
     * The closer cap while the character works out at a gym station (stage 17B), so the movement
     * can be made out on a phone: the body is about 115 px tall on a 390 x 844 screen (20 px without
     * the cap).
     */
    stationMaxFitScale: 0.85,
    /**
     * At a station a narrow screen's camera looks this much nearer (metres on the ground, towards
     * itself), so the body stands in the middle of the screen: lower down, the "Aletler" and "Kalk"
     * buttons covered the legs, which are the movement on the leg machines.
     */
    stationLookNearerM: 5,
    /**
     * The caps are for narrow screens only: up to a fit scale of `from` (a laptop is near 1) they do
     * nothing, from `to` on they hold in full, in between they come in evenly (a tablet).
     */
    narrow: { from: 1.3, to: 2.2 },
    smoothing: 3,
    /** Below this blend the cap is not in force: the next one applies at once, unseen. */
    settledBlend: 0.001,
  },
  /**
   * A roof between the camera and a walker (stage 19C, the carousel's): coming from the gate, the
   * character walks north of it and the camera, south of them, looks through the canopy. The camera
   * then rises (its distance, and the visitor's zoom, stay as they are) until the line of sight
   * passes over the roof's rim, and tilts with it, so the character stays at the same height of the
   * screen (`canopyView.ts`). The fun house and the circus tent (stage 20D) are roofs too: close up,
   * the camera behind a walker north of them was inside them.
   */
  canopy: {
    /**
     * What stands in the way, as flat discs: where they are, how far they reach, and how high the
     * line of sight must be at their edge. The canopy's rim, its peak with the ball and the spire,
     * and the parasol of the kiosk in the garden's north.
     */
    roofs: [
      { ...CAROUSEL.center, radiusM: 5.4, clearM: 7 },
      { ...CAROUSEL.center, radiusM: 0.7, clearM: 11.6 },
      {
        x: CAROUSEL.center.x + CAROUSEL.garden.kiosk.x,
        z: CAROUSEL.center.z + CAROUSEL.garden.kiosk.z,
        radiusM: CAROUSEL.garden.kiosk.roofRadiusM,
        clearM: CAROUSEL.garden.kiosk.roofM,
      },
      // The fun house (its walls and roof; the crown of spikes rises over its south half) and the
      // circus tent (the upper part of its cone).
      overFairPlace("funhouse", 3.5, 7.5),
      overFairPlace("tent", 2.7, 5),
      // The coaster's rails along the promenade: the walk from the square to the gate runs behind them.
      ...overCoasterBow(),
    ],
    /** What is in sight of the character from this height up (its shins: it walks, so the legs count). */
    headM: 0.3,
    /** It comes in evenly over this much to the side of the roof, and as the camera gets beyond it. */
    fadeM: 2,
    maxElevationDeg: 56,
    /** How fast it rises and comes back (per second). */
    smoothing: 3.5,
  },
  /** Metres of zoom per mouse-wheel notch. */
  wheelZoomStep: 2,
  /** Wheel movement that counts as one notch: a mouse notch is 100 px; a trackpad sends many small ones. */
  wheelPixelsPerNotch: 100,
  /** `WheelEvent.deltaMode` LINE and PAGE events are scaled to pixels by these. */
  wheelLinePixels: 16,
  wheelPagePixels: 800,
  /** Two-finger pinch: the zoom distance is divided by the ratio of the finger distances. */
  pinch: {
    /** Fingers closer than this (CSS px) start no pinch (a double-touch with one hand is not one). */
    minStartDistancePx: 24,
  },
  /**
   * Screens shaped differently from `referenceAspect` see a different slice of the world, so the
   * camera orbits at the smallest multiple of the zoom (`fitScaleForAspect`, between `minScale` and
   * `maxScale`) that keeps all four houses in the picture: footprints and roofs (plus
   * `roofHeadroomM` for the flag and the label above) must lie inside it, `margin*` (a share of the
   * half picture) from its edges. `marginBottom` is the larger: the bar of the square covers the
   * lower edge. Solved by bisection.
   */
  fit: {
    marginX: 0.02,
    marginTop: 0.05,
    marginBottom: 0.1,
    roofHeadroomM: 3,
    minScale: 0.8,
    maxScale: 8,
    solveIterations: 22,
    /** A new aspect closer than this to the last one reuses the last answer. */
    aspectEpsilon: 0.0005,
  },
  /** The aspect the elevation boost and the look-ahead below are measured from. */
  referenceAspect: 16 / 9,
  /**
   * A narrow screen also looks down more steeply and less far ahead, so the plaza fills the tall
   * frame instead of leaving half of it to the sky. The blend grows from 0 at `referenceAspect`
   * to 1 at `fullAspect` (a 9:19 phone); at 1 the elevation is raised by `elevationBoostDeg` and
   * the look-ahead shrinks to `lookAheadShare` of `lookAtOffset.z`.
   */
  portrait: { fullAspect: 0.46, elevationBoostDeg: 9, lookAheadShare: 0.55 },
} as const;
