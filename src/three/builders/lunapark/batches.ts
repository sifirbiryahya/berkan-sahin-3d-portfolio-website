import {
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  Sphere,
  Vector3,
  type BufferGeometry,
  type Color,
  type Material,
} from "three";
import { Color as ThreeColor } from "three";

import {
  BUMPER_AREA,
  BUMPER_CENTER,
  BUMPER_COLORS,
  BUMPER_PLAYER_COLOR,
  BUMPER_RIVALS,
  BUMPER_VEHICLE,
  type BumperColor,
} from "@/config/lunapark/bumper";
import { CAROUSEL } from "@/config/lunapark/carousel";
import { COASTER, COASTER_LINE } from "@/config/lunapark/coaster";
import {
  LUNAPARK_NAMES,
  bumperMeshName,
  horseMeshName,
  rideMeshName,
  type RideId,
} from "@/config/lunapark/names";
import { SHIP } from "@/config/lunapark/ship";
import { WHEEL } from "@/config/lunapark/wheel";
import { FAIR_ATLAS_GROUP } from "@/config/models";
import { GROUND_Y } from "@/config/world";
import { degToRad } from "@/lib/geometry";

import { MeshBatch, type ShadowFlags } from "@/three/geometry/batch";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { ModelSet } from "@/three/models/modelSet";
import { cabinMatrix, carMatrix, horseMatrix } from "@/three/rides/rideSeats";

import { toFlatColor } from "../parts/toFlatColor";
import { createModelBatches, type ModelBatches } from "./fairModels";

/**
 * The batches of one ride's moving parts, in the frame of its pivot (the hub of the wheel, the
 * middle of the carousel, the axle of the ship), so the ride driver turns a pivot and the parts go
 * with it: its models, painted and steel parts, and its bulbs (glass: they shine at night).
 */
export interface RideBatches extends ModelBatches {
  bulbs: MeshBatch;
}

/**
 * The batches the fun fair is merged into, one per mesh (one draw call each; docs/adr/0019, 12F):
 * the steps of the build only add parts to them and `mergeSteps` makes the meshes. A batch holds
 * plain geometry in memory (nothing on the graphics card), so an aborted build frees it by dropping
 * the batches. `flat`, `metal` and `atlas` hold everything that stands, in world coordinates.
 */
export interface LunaparkBatches extends ModelBatches {
  /**
   * Timber, standing: the platforms and benches. It is not a mesh of its own: at the merge its
   * colours are baked with the timber's look (`toFlatColor`) and it joins `flat`.
   */
  timber: MeshBatch;
  /** The bulbs that stand still: the signs and the light strings (glass: they shine at night). */
  bulbs: MeshBatch;
  wheel: RideBatches;
  carousel: RideBatches;
  ship: RideBatches;
  /** The cabin (one, hanging from its hook): drawn twelve times as instances. */
  cabin: ModelBatches;
  /** The horses, one of each kind (`addHorses`): drawn twelve times in all as instances, the kinds in turn. */
  horses: ModelBatches[];
  /** A car of the roller coaster's train (one): drawn once per car as instances. */
  car: ModelBatches;
  /** A balloon and a prize bear of the balloon game (one each, drawn as instances), and its dart. */
  balloon: ModelBatches;
  prize: ModelBatches;
  dart: ModelBatches;
  /** A bumper car of each colour (one): drawn once per car of that colour as instances. */
  bumpers: Record<BumperColor, ModelBatches>;
}

/** The rides whose moving parts turn or swing on a pivot (the train's cars are instances only). */
type PivotRideId = Exclude<RideId, "coaster">;

function createRideBatches(): RideBatches {
  return { ...createModelBatches(), bulbs: new MeshBatch() };
}

export function createLunaparkBatches(): LunaparkBatches {
  return {
    ...createModelBatches(),
    timber: new MeshBatch(),
    bulbs: new MeshBatch(),
    wheel: createRideBatches(),
    carousel: createRideBatches(),
    ship: createRideBatches(),
    cabin: createModelBatches(),
    horses: [],
    car: createModelBatches(),
    balloon: createModelBatches(),
    prize: createModelBatches(),
    dart: createModelBatches(),
    bumpers: {
      red: createModelBatches(),
      navy: createModelBatches(),
      amber: createModelBatches(),
    },
  };
}

const SOLID: ShadowFlags = { cast: true, receive: true };
/** A moving part casts no shadow (the shadow map is drawn once and would freeze it); it can receive. */
const MOVING: ShadowFlags = { receive: true };
/** The bulbs shine by themselves: no shadow of theirs, none on them. */
const GLOWING: ShadowFlags = {};

function pivotGroup(name: string, x: number, y: number, z: number): Group {
  const pivot = new Group();
  pivot.name = name;
  pivot.position.set(x, y, z);
  return pivot;
}

/** Room for a cabin, a horse or a car round the point that is moved (metres). */
const PIECE_M = 4;

/** Everywhere the instances of a mesh can be, in its own frame: off the screen it is not drawn. */
const REACH = {
  cabins: new Sphere(new Vector3(), WHEEL.radiusM + PIECE_M),
  horses: new Sphere(new Vector3(), CAROUSEL.platformRadiusM + PIECE_M),
  train: (() => {
    const track = new Sphere().setFromPoints(
      COASTER_LINE.points.map(({ x, y, z }) => new Vector3(x, y, z)),
    );
    track.radius += PIECE_M;
    return track;
  })(),
  bumperCars: new Sphere(
    new Vector3(BUMPER_CENTER.x, GROUND_Y, BUMPER_CENTER.z),
    Math.hypot(BUMPER_AREA.maxX - BUMPER_CENTER.x, BUMPER_AREA.maxZ - BUMPER_CENTER.z) + PIECE_M,
  ),
} as const;

const scratchColor: Color = new ThreeColor();

/**
 * `count` instances of one geometry, each tinted by its own colour (the materials read vertex
 * colours, which are white where the tint should show), placed by `matrixOf(index)`. The matrices
 * change every frame while a ride moves, so they are dynamic.
 */
function instancesOf(
  name: string,
  geometry: BufferGeometry,
  material: Material,
  count: number,
  tints: readonly string[],
  matrixOf: (slot: number, out: Matrix4) => Matrix4,
  reach: Sphere,
): InstancedMesh {
  const instances = new InstancedMesh(geometry, material, count);
  instances.name = name;
  instances.castShadow = false;
  instances.receiveShadow = true;
  // The instances move about: the sphere is all the ground they may be on, not where they are now.
  instances.boundingSphere = reach;
  instances.instanceMatrix.setUsage(DynamicDrawUsage);
  const matrix = new Matrix4();
  for (let slot = 0; slot < count; slot += 1) {
    instances.setMatrixAt(slot, matrixOf(slot, matrix));
    instances.setColorAt(slot, scratchColor.set(tints[slot % tints.length] ?? "#ffffff"));
  }
  instances.instanceMatrix.needsUpdate = true;
  if (instances.instanceColor) instances.instanceColor.needsUpdate = true;
  return instances;
}

const UNTINTED = ["#ffffff"] as const;

/** Where the bumper cars wait, the visitor's first. */
function bumperDocks(): { color: BumperColor; x: number; z: number; yawDeg: number }[] {
  const { x, z, yawDeg } = BUMPER_VEHICLE.dock;
  return [{ color: BUMPER_PLAYER_COLOR, x, z, yawDeg }, ...BUMPER_RIVALS];
}

/**
 * The merging of the batches into the fun fair's meshes, in steps. The steps add the meshes (the
 * standing ones directly, the moving ones on a named pivot each) to `group`, which the caller adds
 * to the scene once they have all run.
 */
export function mergeSteps(
  batches: LunaparkBatches,
  mats: MaterialSet,
  group: Group,
  models?: ModelSet,
): (() => void)[] {
  /** The materials of the model batches. A part is only in `atlas` when its material is there. */
  const materials = {
    flat: mats.flat,
    metal: mats.metal,
    atlas: models?.atlasMaterial(FAIR_ATLAS_GROUP) ?? mats.flat,
  } satisfies Record<keyof ModelBatches, Material>;
  const kinds = ["flat", "metal", "atlas"] as const satisfies readonly (keyof ModelBatches)[];
  const merge = (batch: MeshBatch, name: string, material: Material, shadows: ShadowFlags) =>
    batch.isEmpty ? null : batch.toMesh(name, material, shadows);
  /** A ride's meshes on its pivot. */
  const ride = (id: PivotRideId, at: { x: number; y: number; z: number }): Group => {
    const pivot = pivotGroup(LUNAPARK_NAMES.pivot[id], at.x, at.y, at.z);
    const parts = batches[id];
    for (const kind of kinds) {
      const mesh = merge(parts[kind], rideMeshName(id, kind), materials[kind], MOVING);
      if (mesh) pivot.add(mesh);
    }
    const lights = merge(parts.bulbs, rideMeshName(id, "bulbs"), mats.glass, GLOWING);
    if (lights) pivot.add(lights);
    return pivot;
  };
  /** The instances of a cabin or a horse: the one of its batches that holds it. */
  const instances = (
    part: ModelBatches,
    name: string,
    count: number,
    tints: readonly string[],
    matrixOf: (index: number, out: Matrix4) => Matrix4,
    reach: Sphere,
  ): InstancedMesh | null => {
    for (const kind of kinds) {
      const mesh = merge(part[kind], name, materials[kind], MOVING);
      if (mesh)
        return instancesOf(name, mesh.geometry, materials[kind], count, tints, matrixOf, reach);
    }
    return null;
  };
  return [
    () => {
      // The timber parts take the colours the timber material would give them and ride on `flat`.
      if (!batches.timber.isEmpty) {
        const timber = batches.timber.toMesh("timber", mats.timber, SOLID);
        batches.flat.add(toFlatColor(timber.geometry, "timber", mats));
      }
      for (const kind of kinds) {
        const mesh = merge(batches[kind], LUNAPARK_NAMES[kind], materials[kind], SOLID);
        if (mesh) group.add(mesh);
      }
      const bulbs = merge(batches.bulbs, LUNAPARK_NAMES.bulbs, mats.glass, GLOWING);
      if (bulbs) group.add(bulbs);
    },
    () => {
      const { center, hubY } = WHEEL;
      // The cabins stay upright: they hang on the hub's own (unturned) frame, only their places move.
      const hub = pivotGroup(LUNAPARK_NAMES.wheelHub, center.x, hubY, center.z);
      const cabins = instances(
        batches.cabin,
        LUNAPARK_NAMES.cabins,
        WHEEL.cabinCount,
        WHEEL.cabin.tints,
        (slot, out) => cabinMatrix(0, slot, out),
        REACH.cabins,
      );
      if (cabins) hub.add(cabins);
      group.add(ride("wheel", { x: center.x, y: hubY, z: center.z }), hub);
    },
    () => {
      const { center, horseCount, horse } = CAROUSEL;
      const pivot = ride("carousel", { x: center.x, y: 0, z: center.z });
      const count = batches.horses.length;
      batches.horses.forEach((batch, kind) => {
        // The kinds take the slots in turn; only the one horse of boxes is tinted (a coat for each).
        const mesh = instances(
          batch,
          horseMeshName(kind),
          horseCount / count,
          count > 1 ? UNTINTED : horse.tints,
          (index, out) => horseMatrix(0, index * count + kind, out),
          REACH.horses,
        );
        if (mesh) pivot.add(mesh);
      });
      group.add(pivot);
    },
    () => {
      const { center, apexY } = SHIP;
      group.add(ride("ship", { x: center.x, y: apexY, z: center.z }));
    },
    () => {
      const pivot = pivotGroup(LUNAPARK_NAMES.pivot.coaster, 0, 0, 0);
      const cars = instances(
        batches.car,
        LUNAPARK_NAMES.cars,
        COASTER.train.cars,
        UNTINTED,
        (slot, out) => carMatrix(0, slot, out),
        REACH.train,
      );
      if (cars) pivot.add(cars);
      group.add(pivot);
    },
    () => {
      for (const color of BUMPER_COLORS) {
        // In the order of `createBumperArena`: the visitor's car first, then the rivals.
        const docks = bumperDocks().filter((dock) => dock.color === color);
        const cars = instances(
          batches.bumpers[color],
          bumperMeshName(color),
          docks.length,
          UNTINTED,
          (index, out) => {
            const dock = docks[index];
            if (!dock) throw new Error(`No place for the bumper car ${color} ${index}`);
            return out.makeRotationY(degToRad(dock.yawDeg)).setPosition(dock.x, GROUND_Y, dock.z);
          },
          REACH.bumperCars,
        );
        if (cars) group.add(cars);
      }
    },
  ];
}
