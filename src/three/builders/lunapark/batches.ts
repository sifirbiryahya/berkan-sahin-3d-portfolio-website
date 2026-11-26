import {
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  type BufferGeometry,
  type Color,
  type Material,
} from "three";
import { Color as ThreeColor } from "three";

import { DISTRICT_MODELS } from "@/config/models";
import { CAROUSEL } from "@/config/lunapark/carousel";
import { LUNAPARK_NAMES } from "@/config/lunapark/names";
import { SHIP } from "@/config/lunapark/ship";
import { WHEEL } from "@/config/lunapark/wheel";

import { MeshBatch, type ShadowFlags } from "@/three/geometry/batch";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { ModelSet } from "@/three/models/modelSet";
import { cabinMatrix, horseMatrix } from "@/three/rides/rideSeats";

import { toFlatColor } from "../parts/toFlatColor";

/**
 * The batches the fun fair is merged into, one per mesh (one draw call each; docs/adr/0019, 12F):
 * the steps of the build only add parts to them and `mergeSteps` makes the meshes. A batch holds
 * plain geometry in memory (nothing on the graphics card), so an aborted build frees it by dropping
 * the batches. The standing parts are in world coordinates; each ride's moving parts are in the
 * frame of its pivot (the hub of the wheel, the middle of the carousel, the axle of the ship), so
 * the ride driver turns a pivot and the parts go with it.
 */
export interface LunaparkBatches {
  /** Plain vertex colours, standing: the arch, the booth, the posts, the legs and A-frames, the paths. */
  flat: MeshBatch;
  /**
   * Timber, standing: the loading platforms, the booth's counter, benches. It is not a mesh of its
   * own: at the merge its colours are baked with the timber's look (`toFlatColor`) and it joins `flat`.
   */
  timber: MeshBatch;
  /** The bulbs that stand still: the signs and the light strings (glass: they shine at night). */
  bulbs: MeshBatch;
  /**
   * Standing steel, chrome and brass, drawn with the shiny metal material (stage 15E'): the wheel's legs and
   * axle, the ship's A-frames, the lanterns and the roller coaster.
   */
  metal: MeshBatch;
  /** The textured Poly Haven props (drums, crates, dartboards), drawn with the atlas of the group `lunapark`. */
  atlas: MeshBatch;
  /** The wheel (rims, spokes, lattice, hub; all metal) and its bulbs: turn with the wheel's pivot. */
  wheel: MeshBatch;
  wheelBulbs: MeshBatch;
  /** The cabin (one, hanging from its hook): drawn twelve times as instances. */
  cabin: MeshBatch;
  /** The carousel (platform, poles, canopy) and its bulbs: turn with the carousel's pivot. */
  carousel: MeshBatch;
  carouselBulbs: MeshBatch;
  /** The carousel's brass poles and rings and its chrome column: metal, turning with the carousel. */
  carouselMetal: MeshBatch;
  /** The horse (one): drawn twelve times as instances. */
  horse: MeshBatch;
  /** The ship's hull and benches: swing with the ship's pivot. */
  ship: MeshBatch;
  /** The ship's steel arms, chrome lap bars and brass figurehead: metal, swinging with the ship. */
  shipMetal: MeshBatch;
  /** The bulbs along the ship's gunwales: glass (they shine at night), swinging with the ship. */
  shipBulbs: MeshBatch;
}

export function createLunaparkBatches(): LunaparkBatches {
  return {
    flat: new MeshBatch(),
    timber: new MeshBatch(),
    bulbs: new MeshBatch(),
    metal: new MeshBatch(),
    atlas: new MeshBatch(),
    wheel: new MeshBatch(),
    wheelBulbs: new MeshBatch(),
    cabin: new MeshBatch(),
    carousel: new MeshBatch(),
    carouselBulbs: new MeshBatch(),
    carouselMetal: new MeshBatch(),
    horse: new MeshBatch(),
    ship: new MeshBatch(),
    shipMetal: new MeshBatch(),
    shipBulbs: new MeshBatch(),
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

const scratchColor: Color = new ThreeColor();

/**
 * Twelve instances of one geometry on the flat material, each tinted by its own colour (the
 * material reads vertex colours, which are white where the tint should show), placed by
 * `matrixOf(slot)`. The matrices change every frame while a ride moves, so they are dynamic.
 */
function instancesOf(
  name: string,
  geometry: BufferGeometry,
  material: Material,
  count: number,
  tints: readonly string[],
  matrixOf: (slot: number, out: Matrix4) => Matrix4,
): InstancedMesh {
  const instances = new InstancedMesh(geometry, material, count);
  instances.name = name;
  instances.castShadow = false;
  instances.receiveShadow = true;
  // The instances move far from where they were built: the bounding sphere would be wrong.
  instances.frustumCulled = false;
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
  const merge = (batch: MeshBatch, name: string, material: Material, shadows: ShadowFlags) =>
    batch.isEmpty ? null : batch.toMesh(name, material, shadows);
  return [
    () => {
      // The timber parts take the colours the timber material would give them and ride on `flat`.
      if (!batches.timber.isEmpty) {
        const timber = batches.timber.toMesh("timber", mats.timber, SOLID);
        batches.flat.add(toFlatColor(timber.geometry, "timber", mats));
      }
      const flat = merge(batches.flat, LUNAPARK_NAMES.flat, mats.flat, SOLID);
      const bulbs = merge(batches.bulbs, LUNAPARK_NAMES.bulbs, mats.glass, GLOWING);
      const metal = merge(batches.metal, LUNAPARK_NAMES.metal, mats.metal, SOLID);
      const atlasMaterial = models?.atlasMaterial(DISTRICT_MODELS.lunaparkProps.atlasGroup);
      const atlas = atlasMaterial
        ? merge(batches.atlas, LUNAPARK_NAMES.atlas, atlasMaterial, SOLID)
        : null;
      for (const mesh of [flat, metal, atlas, bulbs]) if (mesh) group.add(mesh);
    },
    () => {
      const hub = pivotGroup(LUNAPARK_NAMES.wheelHub, WHEEL.center.x, WHEEL.hubY, WHEEL.center.z);
      const pivot = pivotGroup(
        LUNAPARK_NAMES.pivot.wheel,
        WHEEL.center.x,
        WHEEL.hubY,
        WHEEL.center.z,
      );
      const frame = merge(batches.wheel, LUNAPARK_NAMES.wheel, mats.metal, MOVING);
      const lights = merge(batches.wheelBulbs, LUNAPARK_NAMES.wheelBulbs, mats.glass, GLOWING);
      for (const mesh of [frame, lights]) if (mesh) pivot.add(mesh);
      const cabin = merge(batches.cabin, LUNAPARK_NAMES.cabins, mats.flat, MOVING);
      if (cabin) {
        // The cabins stay upright: they hang on the hub's own (unturned) frame, only their places move.
        hub.add(
          instancesOf(
            LUNAPARK_NAMES.cabins,
            cabin.geometry,
            mats.flat,
            WHEEL.cabinCount,
            WHEEL.cabin.tints,
            (slot, out) => cabinMatrix(0, slot, out),
          ),
        );
      }
      group.add(pivot, hub);
    },
    () => {
      const pivot = pivotGroup(
        LUNAPARK_NAMES.pivot.carousel,
        CAROUSEL.center.x,
        0,
        CAROUSEL.center.z,
      );
      const body = merge(batches.carousel, LUNAPARK_NAMES.carousel, mats.flat, MOVING);
      const metal = merge(batches.carouselMetal, LUNAPARK_NAMES.carouselMetal, mats.metal, MOVING);
      const lights = merge(
        batches.carouselBulbs,
        LUNAPARK_NAMES.carouselBulbs,
        mats.glass,
        GLOWING,
      );
      for (const mesh of [body, metal, lights]) if (mesh) pivot.add(mesh);
      const horse = merge(batches.horse, LUNAPARK_NAMES.horses, mats.flat, MOVING);
      if (horse) {
        pivot.add(
          instancesOf(
            LUNAPARK_NAMES.horses,
            horse.geometry,
            mats.flat,
            CAROUSEL.horseCount,
            CAROUSEL.horse.tints,
            (slot, out) => horseMatrix(0, slot, out),
          ),
        );
      }
      group.add(pivot);
    },
    () => {
      const pivot = pivotGroup(LUNAPARK_NAMES.pivot.ship, SHIP.center.x, SHIP.apexY, SHIP.center.z);
      const ship = merge(batches.ship, LUNAPARK_NAMES.ship, mats.flat, MOVING);
      const metal = merge(batches.shipMetal, LUNAPARK_NAMES.shipMetal, mats.metal, MOVING);
      const lights = merge(batches.shipBulbs, LUNAPARK_NAMES.shipBulbs, mats.glass, GLOWING);
      for (const mesh of [ship, metal, lights]) if (mesh) pivot.add(mesh);
      group.add(pivot);
    },
  ];
}
