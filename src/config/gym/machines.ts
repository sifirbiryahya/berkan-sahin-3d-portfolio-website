import { CHARACTER } from "../character";
import { degToRad } from "@/lib/geometry";
import type { ParkItem } from "../park/equipment";
import { PALETTE } from "../palette";
import { BENCH_PRESS } from "./equipment";

/**
 * The gym's Sketchfab machines (stage 16, docs/adr/0023) and where they stand. A baked model is
 * centred on x/z (the dumbbell rack keeps the centre it had with the dumbbells the bake drops: its
 * `anchor` makes up for it), stands on y = 0, is in real metres and faces its own way (`facing` in the model's
 * frame). The gym draws it `GYM_MODEL_SCALE` times larger: the character is drawn 1.3 times life
 * size (`CHARACTER.scale`), and every procedural piece of the gym is fitted to it, so a real-size
 * machine is scaled the same way (a seat or a bar then sits where the drawn body reaches).
 *
 * A machine stands in an item frame (`item`, the park's convention: +z is in front, the yaw turns
 * it in the world). The model is turned in that frame by `turnDeg` (a multiple of 90) so the side a
 * user faces points along the item's +z, and moved so its `anchor` (a model point on the floor)
 * lies on the item's origin: for a station the origin is where the body is (stage 16D).
 */

/** The machines are drawn at the character's scale (see above). */
export const GYM_MODEL_SCALE = CHARACTER.scale;

type Triple = readonly [number, number, number];

/**
 * Model-space bounds of the baked gym models (all parts; the desktop file), as `npm run
 * models:bake` writes them. A unit test compares them with the files in `public/models`.
 */
export const GYM_MODEL_BOUNDS = {
  "gym-adjustable-bench": { min: [-0.28, 0, -0.675], max: [0.28, 0.854, 0.674] },
  "gym-air-bike": { min: [-0.335, 0.001, -0.846], max: [0.335, 1.3, 0.847] },
  "gym-cable-trainer": { min: [-0.709, 0, -0.604], max: [0.709, 2.1, 0.604] },
  "gym-dumbbell-rack": { min: [-0.471, 0, 0], max: [0.471, 0.733, 0.41] },
  "gym-incline-press": { min: [-1.003, 0, -0.752], max: [1.002, 1.6, 0.752] },
  "gym-lat-pulldown": { min: [-0.529, 0, -0.599], max: [0.529, 2.2, 0.599] },
  "gym-leg-curl": { min: [-0.482, 0, -0.626], max: [0.48, 1.5, 0.626] },
  "gym-leg-extension": { min: [-0.801, 0, -0.54], max: [0.802, 1.498, 0.537] },
  "gym-leg-press": { min: [-1.1, 0, -0.49], max: [1.1, 1.381, 0.49] },
  "gym-locker": { min: [-0.233, 0, -0.183], max: [0.233, 1.804, 0.183] },
  "gym-pack-bar-rack": { min: [-0.434, 0, -0.764], max: [0.434, 1.445, 0.764] },
  "gym-pack-shoulder-press": { min: [-0.801, 0, -0.831], max: [0.801, 1.743, 0.831] },
  "gym-pec-deck": { min: [-0.567, 0, -0.7], max: [0.567, 1.999, 0.7] },
  "gym-plate-45": { min: [-0.225, 0, -0.018], max: [0.225, 0.45, 0.018] },
  "gym-power-tower": { min: [-0.618, 0.007, -0.507], max: [0.623, 2.101, 0.506] },
  "gym-roman-chair": { min: [-0.899, 0, -0.466], max: [0.901, 0.999, 0.46] },
  "gym-seated-row": { min: [-0.822, 0, -0.793], max: [0.822, 1.598, 0.793] },
  "gym-squat-rack": { min: [-0.841, 0, -0.716], max: [0.84, 2.2, 0.716] },
  "gym-treadmill": { min: [-0.95, 0, -0.518], max: [0.95, 1.472, 0.518] },
  "gym-water-cooler": { min: [-0.156, 0.003, -0.168], max: [0.156, 1.15, 0.165] },
  "gym-weight-bench": { min: [-0.851, 0, -0.496], max: [0.851, 0.991, 0.498] },
} as const satisfies Record<string, { min: Triple; max: Triple }>;

export type GymModelId = keyof typeof GYM_MODEL_BOUNDS;

/** Every gym model id (they load with the districts' models, `DISTRICT_MODELS.gym`). */
export const GYM_MODEL_IDS = Object.keys(GYM_MODEL_BOUNDS) as readonly GymModelId[];

/** The 45 lb plate: the barbells' plates are drawn from it (`config/gym/equipment` `BARBELL`). */
export const GYM_PLATE_MODEL: GymModelId = "gym-plate-45";

/** A quarter turn of the model in its item frame. */
export type GymTurn = 0 | 90 | 180 | -90;

export interface GymMachine {
  /** Unique; the obstacle is `gym:<id>`. */
  id: string;
  model: GymModelId;
  item: ParkItem;
  turnDeg: GymTurn;
  /** The model point (x, z, model space) that lies on the item's origin. */
  anchor: { x: number; z: number };
  /** On the platform's rubber or on the machine hall's floor (both lifted by the same hair). */
  zone: "platform" | "hall";
  /** Built on the low tier too. */
  essential: boolean;
  /**
   * Low or small: a few pixels from the fun fair. The medium and high tiers merge it apart from the
   * tall frames, so it can be left out from far off (`GYM_FINE_SEEN_WITHIN_M`).
   */
  lowProfile?: boolean;
  /** A wider navigation footprint across the item (its x), for parts drawn apart (a barbell's plates). */
  solidWidthM?: number;
  /** Parts of the baked model that a station moves (drawn on a pivot of their own, not here). */
  moving?: readonly string[];
}

/** The lat pulldown's bar: the part of the baked model that moves (`npm run models:bake` splits it). */
export const LAT_BAR_PART = "bar";
/** The other machines' moving parts, split by the bake as whole connected pieces (docs/adr/0023). */
export const MACHINE_PARTS = {
  pecArmLeft: "arm-left",
  pecArmRight: "arm-right",
  /** The seated row's two arms with their plates, the leg machines' arm with its roller. */
  lever: "lever",
  sled: "sled",
  crank: "crank",
} as const;

/** The yaw of a row of machines: facing south (towards the camera) or north. */
const SOUTH = 0;
const NORTH = 180;
/** Facing east (the hall's west wall: lockers, spares). */
const EAST = 90;
const ORIGIN = { x: 0, z: 0 } as const;

/** The rows of the machine hall (world z of each row's middle) and its columns (world x). */
const HALL_ROWS = { cables: 81.8, seated: 88.5, dumbbells: 92.6, back: 95.5 } as const;
const HALL_COLUMNS = [6, 10, 14, 18] as const;
/** The lockers stand side by side along the hall's west wall, facing east. */
const LOCKERS = { count: 5, x: 0.75, fromZ: 80.6, pitchM: 0.62 } as const;

function column(index: 0 | 1 | 2 | 3): number {
  return HALL_COLUMNS[index];
}

/**
 * The bench press's model: its pad runs along the model's x with the rack at +x (the head end).
 * Turned a quarter, the head lies towards the item's -z as on the old bench; the hips (model x
 * -0.43, a thigh's length from the pad's foot end, so the shins hang off it) lie on the origin.
 */
const BENCH_HIPS_MODEL_X = -0.43;
/** The squat rack: the lifter stands this far (model z) in front of the rack's middle, under the hooks. */
const SQUAT_SPOT_MODEL_Z = 0.45;

/** A dumbbell rack: its trays are open towards the model's -z, so half a turn faces them to the item's front. */
function dumbbellRack(
  id: string,
  at: { x: number; z: number },
  zone: GymMachine["zone"],
  essential: boolean,
): GymMachine {
  return {
    id,
    model: "gym-dumbbell-rack",
    item: { at, yawDeg: SOUTH },
    turnDeg: 180,
    anchor: { x: 0, z: GYM_MODEL_BOUNDS["gym-dumbbell-rack"].max[2] / 2 },
    zone,
    essential,
    lowProfile: true,
  };
}

export const GYM_MACHINES: readonly GymMachine[] = [
  // The platform: the swapped pieces.
  {
    id: "bench-press",
    lowProfile: true,
    model: "gym-weight-bench",
    item: BENCH_PRESS.item,
    turnDeg: 90,
    anchor: { x: BENCH_HIPS_MODEL_X, z: 0 },
    zone: "platform",
    essential: true,
    solidWidthM: BENCH_PRESS.solidHalfDepth * 2,
  },
  {
    id: "squat-rack",
    model: "gym-squat-rack",
    item: { at: { x: 16.5, z: 58.6 }, yawDeg: SOUTH },
    turnDeg: 0,
    anchor: { x: 0, z: SQUAT_SPOT_MODEL_Z },
    zone: "platform",
    essential: true,
  },
  dumbbellRack("dumbbell-rack", { x: 18.75, z: 58 }, "platform", true),
  {
    id: "cable",
    model: "gym-cable-trainer",
    item: { at: { x: 4.2, z: 56.6 }, yawDeg: SOUTH },
    turnDeg: 0,
    anchor: ORIGIN,
    zone: "platform",
    essential: true,
  },
  {
    id: "power-tower",
    model: "gym-power-tower",
    item: { at: { x: 4.2, z: 60.4 }, yawDeg: SOUTH },
    turnDeg: 0,
    anchor: ORIGIN,
    zone: "platform",
    essential: true,
  },
  // The hall, first row: machines whose stack or console is in front of the user face north, so
  // the follow camera (south of the character) sees the user, not the frame.
  {
    id: "lat-pulldown",
    model: "gym-lat-pulldown",
    item: { at: { x: column(0), z: HALL_ROWS.cables }, yawDeg: NORTH },
    turnDeg: 90,
    anchor: ORIGIN,
    zone: "hall",
    essential: true,
    moving: [LAT_BAR_PART],
  },
  {
    id: "seated-row",
    lowProfile: true,
    model: "gym-seated-row",
    item: { at: { x: column(1), z: HALL_ROWS.cables }, yawDeg: NORTH },
    turnDeg: 180,
    anchor: ORIGIN,
    zone: "hall",
    essential: true,
    moving: [MACHINE_PARTS.lever],
  },
  {
    id: "treadmill",
    lowProfile: true,
    model: "gym-treadmill",
    item: { at: { x: column(2), z: HALL_ROWS.cables }, yawDeg: NORTH },
    turnDeg: 90,
    anchor: ORIGIN,
    zone: "hall",
    essential: true,
  },
  {
    id: "air-bike",
    lowProfile: true,
    model: "gym-air-bike",
    item: { at: { x: column(3), z: HALL_ROWS.cables }, yawDeg: NORTH },
    turnDeg: 0,
    anchor: ORIGIN,
    zone: "hall",
    essential: true,
    moving: [MACHINE_PARTS.crank],
  },
  // Second row: seated machines facing the camera.
  {
    id: "pec-deck",
    model: "gym-pec-deck",
    item: { at: { x: column(0), z: HALL_ROWS.seated }, yawDeg: SOUTH },
    turnDeg: -90,
    anchor: ORIGIN,
    zone: "hall",
    essential: true,
    moving: [MACHINE_PARTS.pecArmLeft, MACHINE_PARTS.pecArmRight],
  },
  {
    id: "leg-extension",
    lowProfile: true,
    model: "gym-leg-extension",
    item: { at: { x: column(1), z: HALL_ROWS.seated }, yawDeg: SOUTH },
    turnDeg: -90,
    anchor: ORIGIN,
    zone: "hall",
    essential: true,
    moving: [MACHINE_PARTS.lever],
  },
  {
    id: "leg-curl",
    lowProfile: true,
    model: "gym-leg-curl",
    item: { at: { x: column(2), z: HALL_ROWS.seated }, yawDeg: SOUTH },
    turnDeg: 0,
    anchor: ORIGIN,
    zone: "hall",
    essential: true,
    moving: [MACHINE_PARTS.lever],
  },
  {
    id: "adjustable-bench",
    lowProfile: true,
    model: "gym-adjustable-bench",
    item: { at: { x: column(3), z: HALL_ROWS.seated }, yawDeg: SOUTH },
    turnDeg: 0,
    anchor: ORIGIN,
    zone: "hall",
    essential: true,
  },
  // Back row: the leg press (its sled north of the user) and the incline press.
  {
    id: "leg-press",
    lowProfile: true,
    model: "gym-leg-press",
    item: { at: { x: 7.5, z: HALL_ROWS.back }, yawDeg: NORTH },
    turnDeg: -90,
    anchor: ORIGIN,
    zone: "hall",
    essential: true,
    moving: [MACHINE_PARTS.sled],
  },
  {
    id: "incline-press",
    lowProfile: true,
    model: "gym-incline-press",
    item: { at: { x: 12.5, z: HALL_ROWS.back }, yawDeg: NORTH },
    turnDeg: 0,
    anchor: ORIGIN,
    zone: "hall",
    essential: false,
  },
  // The dumbbell area: two full racks behind the free-weight spots, side by side.
  dumbbellRack("dumbbell-rack-2", { x: 16.4, z: HALL_ROWS.dumbbells }, "hall", true),
  dumbbellRack("dumbbell-rack-3", { x: 17.75, z: HALL_ROWS.dumbbells }, "hall", false),
  // Along the west wall, under the awning, facing east.
  ...Array.from({ length: LOCKERS.count }, (_, index): GymMachine => ({
    id: `locker-${index + 1}`,
    model: "gym-locker",
    item: { at: { x: LOCKERS.x, z: LOCKERS.fromZ + index * LOCKERS.pitchM }, yawDeg: EAST },
    turnDeg: 0,
    anchor: ORIGIN,
    zone: "hall",
    essential: true,
  })),
  {
    id: "water-cooler",
    lowProfile: true,
    model: "gym-water-cooler",
    item: { at: { x: 0.75, z: 84.2 }, yawDeg: EAST },
    turnDeg: 0,
    anchor: ORIGIN,
    zone: "hall",
    essential: false,
  },
  {
    id: "pack-bar-rack",
    model: "gym-pack-bar-rack",
    item: { at: { x: 1.6, z: 86.6 }, yawDeg: EAST },
    turnDeg: 0,
    anchor: ORIGIN,
    zone: "hall",
    essential: false,
  },
  {
    id: "pack-shoulder-press",
    model: "gym-pack-shoulder-press",
    item: { at: { x: 1.75, z: 89.8 }, yawDeg: EAST },
    turnDeg: 0,
    anchor: ORIGIN,
    zone: "hall",
    essential: false,
  },
  {
    id: "roman-chair",
    lowProfile: true,
    model: "gym-roman-chair",
    item: { at: { x: 1.5, z: 93.8 }, yawDeg: EAST },
    turnDeg: 0,
    anchor: ORIGIN,
    zone: "hall",
    essential: false,
  },
];

/** A model-space point (metres, before the scale). */
export interface ModelPoint {
  x: number;
  y: number;
  z: number;
}

/**
 * Points measured on the baked models for the stations (stage 16D), model space: where the seat's
 * top lies under the hips (the hips joint is placed over it), the weight bench's pad and the hooks
 * its bar rested on (the bar is dropped in the bake: the moving barbell rests there instead), the
 * squat rack's hooks and the lat pulldown's bar (a part of its own, `bar`). Read off the bake's
 * vertices (the seat cushions' tops, the removed bars' middles). The machines with a moving part
 * also have its hinge (the middle of the bolt it turns on), the point the body holds or pushes and
 * how far it goes in a repetition (`deg`: about the user's own left-right axis, positive leans the
 * top forwards; `slideM`: along the rail): `linkage.ts` works the poses out from them.
 */
export const GYM_MODEL_FIT = {
  weightBench: {
    padTopY: 0.39,
    /** The pad along the model's x (the head end at +x) and its half width. */
    pad: { fromX: -0.85, toX: 0.53, halfWidthZ: 0.16 },
    hooks: { x: 0.424, y: 0.911, z: 0 },
    /** The uprights the hooks are on: along x, and their inner face across (each side). */
    uprights: { fromX: 0.38, toX: 0.46, innerZ: 0.41 },
  },
  squatRack: { hooks: { x: 0, y: 1.45, z: 0.085 } },
  latPulldown: {
    seat: { x: 0.392, y: 0.62, z: 0 },
    bar: { x: 0.3925, y: 1.8315, z: 0 },
    /** Where the cable leaves the pulley over the bar. */
    pulley: { x: 0.385, y: 2.08, z: 0 },
    cable: { radiusM: 0.007, color: PALETTE.charcoal },
  },
  adjustableBench: { seat: { x: 0, y: 0.44, z: 0.27 } },
  pecDeck: {
    seat: { x: 0.325, y: 0.5, z: 0.1525 },
    /** The arms hang from upright hinges (the left one is at -z); a pad's middle at rest. */
    hingeLeft: { x: 0.32, y: 1.6, z: -0.002 },
    hingeRight: { x: 0.32, y: 1.6, z: 0.307 },
    padLeft: { x: 0.2645, y: 1.0275, z: -0.298 },
    /** The hands are this high, the forearms' axis this far behind the pads' middle. */
    gripY: 1.25,
    behindPadM: 0.075,
    /** How far the arms swing in towards each other. */
    deg: { rest: 0, peak: 92 },
  },
  seatedRow: {
    seat: { x: 0, y: 0.89, z: 0.61 },
    hinge: { x: 0, y: 0.443, z: -0.0375 },
    gripLeft: { x: -0.2315, y: 1.49, z: -0.63 },
    deg: { rest: -32, peak: -51 },
  },
  legPress: {
    seat: { x: -0.15, y: 0.22, z: 0 },
    reclineDeg: 45,
    /** The middle of the foot plate; its face towards the feet is this much nearer. */
    plate: { x: 0.139, y: 0.897, z: 0 },
    plateHalfM: 0.02,
    /** Where the ankles are on the plate: over the hips along the body, out from its middle. */
    ankleUpM: 0.03,
    /** The hands hold the grips beside the seat. */
    gripLeft: { x: -0.07, y: 0.315, z: -0.383 },
    /** The sled along its rail from where it stands: the legs long, the knees at the chest. */
    slideM: { rest: 0.2, peak: -0.12 },
  },
  legExtension: {
    seat: { x: -0.0485, y: 0.397, z: 0.33 },
    reclineDeg: 12,
    hinge: { x: 0.405, y: 0.497, z: 0 },
    knee: { x: 0.405, y: 0.497, z: 0.33 },
    roller: { x: 0.6205, y: 0.499, z: 0.29 },
    deg: { rest: 56, peak: -22 },
  },
  legCurl: {
    seat: { x: 0.205, y: 0.495, z: -0.044 },
    reclineDeg: 18,
    hinge: { x: -0.143, y: 0.55, z: 0.357 },
    knee: { x: 0.205, y: 0.55, z: 0.415 },
    roller: { x: 0.141, y: 0.442, z: 0.5695 },
    deg: { rest: 0, peak: 65 },
  },
  airBike: {
    seat: { x: 0, y: 0.93, z: -0.49 },
    axle: { x: 0, y: 0.3665, z: -0.2625 },
    pedalLeft: { x: 0.193, y: 0.172, z: -0.306 },
    gripLeft: { x: 0.27, y: 1.28, z: 0.07 },
  },
  treadmill: { deck: { x: 0.15, y: 0.2, z: 0 } },
} as const satisfies Record<string, Record<string, ModelPoint | number | object>>;

/** The machine with this id (throws: the layout's ids are fixed). */
export function gymMachine(id: string): GymMachine {
  const found = GYM_MACHINES.find((machine) => machine.id === id);
  if (!found) throw new Error(`The gym has no machine "${id}"`);
  return found;
}

/**
 * A model-space point of a machine in its item's frame (drawn metres): moved by the anchor,
 * scaled and turned. `y` is only scaled.
 */
export function machinePoint(
  machine: Pick<GymMachine, "turnDeg" | "anchor">,
  point: { x: number; y?: number; z: number },
): { x: number; y: number; z: number } {
  const turn = degToRad(machine.turnDeg);
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const x = (point.x - machine.anchor.x) * GYM_MODEL_SCALE;
  const z = (point.z - machine.anchor.z) * GYM_MODEL_SCALE;
  return { x: x * cos + z * sin, y: (point.y ?? 0) * GYM_MODEL_SCALE, z: -x * sin + z * cos };
}

/** A machine's footprint as a box of its item's frame: across (x), along (z), and its middle. */
export interface MachineFootprint {
  width: number;
  depth: number;
  offsetX: number;
  offsetZ: number;
}

/** The footprint of a machine's baked bounds (turned and scaled), widened by `solidWidthM`. */
export function machineFootprint(machine: GymMachine): MachineFootprint {
  const { min, max } = GYM_MODEL_BOUNDS[machine.model];
  const corners = [
    machinePoint(machine, { x: min[0], z: min[2] }),
    machinePoint(machine, { x: max[0], z: max[2] }),
  ];
  const xs = corners.map((corner) => corner.x);
  const zs = corners.map((corner) => corner.z);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minZ = Math.min(...zs);
  const maxZ = Math.max(...zs);
  return {
    width: Math.max(maxX - minX, machine.solidWidthM ?? 0),
    depth: maxZ - minZ,
    offsetX: (minX + maxX) / 2,
    offsetZ: (minZ + maxZ) / 2,
  };
}

/**
 * The lockers lost their door detail with the texture (docs/adr/0023): each door gets vent slats
 * near its top and a handle, drawn by code on the door face (model space: the door is the model's
 * +z face). A stand-in, drawn when a machine's model did not load (tests without the files), is a
 * dark box of the model's size.
 */
export const GYM_MACHINE_DETAIL = {
  /**
   * The dumbbells on a rack's three trays (the source model's lay on the floor and are dropped in
   * the bake): `perTray` side by side, growing along the tray and from the top tray down. A tray's
   * middle is given in model space, over its slope; the dumbbells are drawn metres like the free ones.
   */
  dumbbellRack: {
    perTray: 6,
    pitchM: 0.172,
    tiltDeg: 20,
    trays: [
      { y: 0.635, z: 0.29, mark: PALETTE.safety },
      { y: 0.43, z: 0.215, mark: PALETTE.steel },
      { y: 0.235, z: 0.145, mark: PALETTE.brick },
    ],
  },
  locker: {
    doorZ: GYM_MODEL_BOUNDS["gym-locker"].max[2],
    slats: { count: 5, fromY: 1.42, pitchM: 0.05, widthM: 0.26, heightM: 0.014, depthM: 0.008 },
    slatColor: PALETTE.charcoal,
    handle: { x: 0.15, y: 1.02, widthM: 0.022, heightM: 0.14, depthM: 0.03 },
    handleColor: PALETTE.chrome,
  },
  standIn: { color: PALETTE.gunmetal },
} as const;
