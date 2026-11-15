/**
 * Names and labels of the motor boat (stage 12E), apart from `boat.ts` so that the UI (the "Aletler"
 * menu and the status line) reads them without pulling in the simulation numbers, the scenery and
 * the world layout that live there. Plain data with no imports.
 */

/** Names of the boat's objects in the built scene. */
export const PIER_BOAT = {
  /** The id of the vehicle target (`{ kind: "vehicle", vehicleId }`). */
  id: "boat",
  /** The pivot the boat's mesh hangs on: the driver moves and tilts it. */
  pivot: "pier:boat",
  mesh: "pier:boat:mesh",
  /** Turkish name, said in the status and the "Aletler" menu. */
  label: "Tekne",
} as const;

/** The test probe clicks the boat this high over the water (metres). */
export const BOAT_PROBE_HEIGHT_M = 0.4;
