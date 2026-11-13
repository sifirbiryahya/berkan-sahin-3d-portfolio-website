import {
  Group,
  Matrix4,
  Object3D,
  Vector3,
  Float32BufferAttribute,
  BufferGeometry,
  type Color,
} from "three";

import type { Vec3 } from "@/lib/geometry";

import { bakeAo, paintBy, prepare } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import {
  boxGeometry,
  coneGeometry,
  cylinderGeometry,
  icosphereGeometry,
  place,
  type BoxFace,
  type Placement,
} from "@/three/geometry/shapes";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { SurfaceName } from "@/three/materials/surfaces";

import { styled } from "../style";

import { faceGrid, type GridSpec } from "./faceGrid";

/** The material batches of a room: every part goes into the batch of the material it is made of. */
export const ROOM_BATCHES = [
  "timber",
  "planks",
  "plaster",
  "stone",
  "terracotta",
  "flat",
  "foliage",
  "glass",
] as const;
export type RoomBatchName = (typeof ROOM_BATCHES)[number];

/** Texture scale baked into the UV of each batch (`null`: plain vertex colours). */
const BATCH_SURFACE: Record<RoomBatchName, SurfaceName | null> = {
  timber: "timber",
  planks: "planks",
  plaster: "plaster",
  stone: "stone",
  terracotta: "roof",
  flat: null,
  foliage: null,
  glass: null,
};

/** The shared material each batch is drawn with. */
const BATCH_MATERIAL = {
  timber: "timber",
  planks: "planks",
  plaster: "plaster",
  stone: "stone",
  terracotta: "roof",
  flat: "flat",
  foliage: "foliage",
  glass: "glass",
} as const satisfies Record<RoomBatchName, keyof MaterialSet>;

/** Name of the empty objects that mark where a light belongs. */
/**
 * Named objects a room's group carries for its renderer: where a lamp's light goes, and where a
 * window's glass is (the walkable room shows the real square behind it, docs/adr/0017).
 */
export const ROOM_ANCHORS = { lamp: "anchor:lamp", windowView: "anchor:window-view" } as const;

/** What a window-view marker carries: the size of the glass (its object faces into the room, +z). */
export interface WindowViewMarker {
  width: number;
  height: number;
}

export interface BoxSpec {
  size: Vec3;
  /** Centre of the box, in the frame of the current item. */
  at: Vec3;
  color: string;
  rotation?: Vec3;
  omit?: readonly BoxFace[];
}

export interface CylinderSpec {
  radiusTop: number;
  radiusBottom: number;
  height: number;
  segments: number;
  /** Centre of the foot (the cylinder stands on this point unless it is turned). */
  at: Vec3;
  color: string;
  rotation?: Vec3;
  scale?: Vec3;
}

export interface SphereSpec {
  radius: number;
  detail: number;
  at: Vec3;
  color: string;
  scale?: Vec3;
  rotation?: Vec3;
}

const VERTEX_SIZE = 3;
const POLYGON_NORMAL = [0, 0, 1] as const;

/**
 * What the parts draw with. It holds the material batches and the frame of the item being built
 * (every part is made in its own frame, then moved by `frame` when it is added), and collects the
 * anchors of lights. Parts never touch a mesh or a material.
 */
export class RoomKit {
  readonly batches: Record<RoomBatchName, MeshBatch> = {
    timber: new MeshBatch(),
    planks: new MeshBatch(),
    plaster: new MeshBatch(),
    stone: new MeshBatch(),
    terracotta: new MeshBatch(),
    flat: new MeshBatch(),
    foliage: new MeshBatch(),
    glass: new MeshBatch(),
  };
  readonly anchors: Object3D[] = [];
  /** Placement of the item that is being built (identity for the shell). */
  frame = new Matrix4();

  private readonly scratch = new Vector3();

  private readonly scratchMatrix = new Matrix4();

  /** Build with an extra transform applied after the item frame (a tilted picture, say). */
  withFrame(extra: Matrix4, build: () => void): void {
    const saved = this.frame;
    this.frame = saved.clone().multiply(extra);
    build();
    this.frame = saved;
  }

  /** Add a finished part (already painted) to a batch, moved into the room by the item frame. */
  add(batch: RoomBatchName, geometry: BufferGeometry): void {
    this.batches[batch].add(geometry, this.frame);
  }

  /**
   * Paint and texture a prepared part, then add it. `occlusion` (optional) darkens its vertex
   * colours by a factor per vertex (baked ambient occlusion; positions are in the item's frame).
   */
  addStyled(
    batch: RoomBatchName,
    geometry: BufferGeometry,
    color: string,
    occlusion?: (position: Vector3, normal: Vector3) => number,
  ): void {
    const part = styled(geometry, BATCH_SURFACE[batch], color);
    this.add(batch, occlusion ? bakeAo(part, occlusion) : part);
  }

  /** A flat grid of quads (so a baked falloff has vertices); its normal is `uDir` x `vDir`. */
  grid(
    batch: RoomBatchName,
    spec: GridSpec,
    color: string,
    occlusion?: (position: Vector3, normal: Vector3) => number,
  ): void {
    this.addStyled(batch, faceGrid(spec), color, occlusion);
  }

  /** A grid face painted vertex by vertex (a sky gradient); `colorAt` gets the vertex position. */
  paintedGrid(
    batch: RoomBatchName,
    spec: GridSpec,
    colorAt: (position: Vector3, out: Color) => void,
  ): void {
    this.add(batch, paintBy(faceGrid(spec), colorAt));
  }

  box(batch: RoomBatchName, spec: BoxSpec): void {
    const geometry = boxGeometry(spec.size, spec.omit ?? []);
    const placement: Placement = spec.rotation
      ? { position: spec.at, rotation: spec.rotation }
      : { position: spec.at };
    this.addStyled(batch, place(geometry, placement), spec.color);
  }

  cylinder(batch: RoomBatchName, spec: CylinderSpec): void {
    const geometry = cylinderGeometry(
      spec.radiusTop,
      spec.radiusBottom,
      spec.height,
      spec.segments,
    );
    const placement: Placement = { position: spec.at };
    if (spec.rotation) placement.rotation = spec.rotation;
    if (spec.scale) placement.scale = spec.scale;
    this.addStyled(batch, place(geometry, placement), spec.color);
  }

  cone(
    batch: RoomBatchName,
    radius: number,
    height: number,
    segments: number,
    at: Vec3,
    color: string,
    scale?: Vec3,
  ): void {
    const placement: Placement = scale ? { position: at, scale } : { position: at };
    this.addStyled(batch, place(coneGeometry(radius, height, segments), placement), color);
  }

  sphere(batch: RoomBatchName, spec: SphereSpec): void {
    const placement: Placement = { position: spec.at };
    if (spec.scale) placement.scale = spec.scale;
    if (spec.rotation) placement.rotation = spec.rotation;
    this.addStyled(
      batch,
      place(icosphereGeometry(spec.radius, spec.detail), placement),
      spec.color,
    );
  }

  /**
   * A flat convex polygon facing +z at depth `z` (counter-clockwise points in x, y): a pennant tail,
   * a sail, a hill seen through the window.
   */
  polygon(
    batch: RoomBatchName,
    points: readonly (readonly [number, number])[],
    z: number,
    color: string,
  ): void {
    const [first, ...rest] = points;
    if (!first) return;
    const positions: number[] = [];
    for (let i = 0; i + 1 < rest.length; i += 1) {
      const second = rest[i];
      const third = rest[i + 1];
      if (!second || !third) continue;
      for (const [x, y] of [first, second, third]) positions.push(x, y, z);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, VERTEX_SIZE));
    const normals = Array.from(
      { length: positions.length / VERTEX_SIZE },
      () => POLYGON_NORMAL,
    ).flat();
    geometry.setAttribute("normal", new Float32BufferAttribute(normals, VERTEX_SIZE));
    this.addStyled(batch, prepare(geometry), color);
  }

  /** Mark a place for a light (`local` is in the frame of the current item; `intensity` scales it). */
  anchor(name: string, local: Vec3, intensity = 1): void {
    const anchor = new Object3D();
    anchor.name = name;
    // How strong the light that goes here is, as a share of the room's lamp light.
    anchor.userData = { intensity };
    this.scratch.set(local.x, local.y, local.z).applyMatrix4(this.frame);
    anchor.position.copy(this.scratch);
    this.anchors.push(anchor);
  }

  /**
   * Mark a window's glass: centred at `local` in the current item's frame, facing as the frame does
   * (+z into the room), `width` by `height`.
   */
  windowView(local: Vec3, width: number, height: number): void {
    const marker = new Object3D();
    marker.name = ROOM_ANCHORS.windowView;
    const data: WindowViewMarker = { width, height };
    marker.userData = data;
    this.frame
      .clone()
      .multiply(this.scratchMatrix.makeTranslation(local.x, local.y, local.z))
      .decompose(marker.position, marker.quaternion, marker.scale);
    this.anchors.push(marker);
  }

  /** Merge the batches into meshes (one draw call per material); the kit is spent afterwards. */
  toGroup(mats: MaterialSet): Group {
    const group = new Group();
    for (const name of ROOM_BATCHES) {
      const batch = this.batches[name];
      if (batch.isEmpty) continue;
      const solid = name !== "glass";
      const material = mats[BATCH_MATERIAL[name]];
      group.add(batch.toMesh(name, material, { cast: solid, receive: solid }));
    }
    for (const anchor of this.anchors) group.add(anchor);
    return group;
  }
}
