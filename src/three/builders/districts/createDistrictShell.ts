import { BufferGeometry, CircleGeometry, Color, Float32BufferAttribute, Group } from "three";

import { BUILDER_COLORS } from "@/config/builders";
import { DISTRICT_SHELL, gatePose, type District, type DistrictGate } from "@/config/districts";
import { FENCE } from "@/config/props";
import { GROUND_Y } from "@/config/world";

import { prepare } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import { place, quadGeometry } from "@/three/geometry/shapes";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import { block, styled } from "../parts/style";
import { landColor } from "../terrain";

const QUARTER_TURN = Math.PI / 2;
const HALF = 1 / 2;

/** A straight stretch of fence on the ground, from `from` to `to` along x or along z. */
interface Run {
  from: number;
  to: number;
  /** The fixed coordinate (z for a run along x, x for a run along z). */
  at: number;
  alongX: boolean;
}

/** The four sides of a district's outline, cut open where its gates are. */
export function fenceRuns(district: District): Run[] {
  const { minX, maxX, minZ, maxZ } = district.bounds;
  const sides: { side: DistrictGate["side"]; run: Run }[] = [
    { side: "north", run: { from: minX, to: maxX, at: minZ, alongX: true } },
    { side: "south", run: { from: minX, to: maxX, at: maxZ, alongX: true } },
    { side: "west", run: { from: minZ, to: maxZ, at: minX, alongX: false } },
    { side: "east", run: { from: minZ, to: maxZ, at: maxX, alongX: false } },
  ];
  return sides.flatMap(({ side, run }) => {
    const gaps = district.gates
      .filter((gate) => gate.side === side)
      .map((gate) => ({ from: gate.at - gate.width / 2, to: gate.at + gate.width / 2 }))
      .sort((a, b) => a.from - b.from);
    const runs: Run[] = [];
    let start = run.from;
    for (const gap of gaps) {
      if (gap.from > start) runs.push({ ...run, from: start, to: gap.from });
      start = Math.max(start, gap.to);
    }
    if (run.to > start) runs.push({ ...run, from: start, to: run.to });
    return runs;
  });
}

/** Posts in equal bays (none farther apart than `maxBayM`) and the rails between them. */
function addFenceRun(batch: MeshBatch, run: Run): void {
  const length = run.to - run.from;
  const bays = Math.max(1, Math.ceil(length / DISTRICT_SHELL.maxBayM));
  const point = (along: number, y: number) =>
    run.alongX ? { x: along, y, z: run.at } : { x: run.at, y, z: along };
  for (let i = 0; i <= bays; i += 1) {
    batch.add(
      block({
        size: { x: FENCE.postSize, y: FENCE.postHeight, z: FENCE.postSize },
        at: point(run.from + (length * i) / bays, GROUND_Y + FENCE.postHeight * HALF),
        surface: "timber",
        color: BUILDER_COLORS.fence,
        omit: ["ny"],
      }),
    );
  }
  for (const y of FENCE.railLevels) {
    batch.add(
      block({
        size: run.alongX
          ? { x: length, y: FENCE.railHeight, z: FENCE.railDepth }
          : { x: FENCE.railDepth, y: FENCE.railHeight, z: length },
        at: point(run.from + length * HALF, GROUND_Y + y),
        surface: "timber",
        color: BUILDER_COLORS.fence,
      }),
    );
  }
}

/** The two tall posts of a gate and the name board over its gap (the same timber mesh: planks use the same texture pack). */
function addGate(timber: MeshBatch, district: District, gate: DistrictGate) {
  const { point } = gatePose(district, gate);
  const alongX = gate.side === "north" || gate.side === "south";
  const { gatePost, board } = DISTRICT_SHELL;
  for (const sign of [-1, 1]) {
    const offset = (sign * (gate.width + gatePost.size)) / 2;
    timber.add(
      block({
        size: { x: gatePost.size, y: gatePost.height, z: gatePost.size },
        at: {
          x: point.x + (alongX ? offset : 0),
          y: GROUND_Y + gatePost.height * HALF,
          z: point.z + (alongX ? 0 : offset),
        },
        surface: "timber",
        color: gatePost.color,
        omit: ["ny"],
      }),
    );
  }
  const span = gate.width + gatePost.size * 2;
  timber.add(
    block({
      size: alongX
        ? { x: span, y: board.height, z: board.thickness }
        : { x: board.thickness, y: board.height, z: span },
      at: {
        x: point.x,
        y: GROUND_Y + gatePost.height - board.belowTop - board.height * HALF,
        z: point.z,
      },
      surface: "timber",
      color: board.color,
    }),
  );
}

const COMPONENTS = 3;

/**
 * A floor painted with the land's own colours: a grid of upward facing triangles over the
 * district, each node coloured by `landColor` times the floor's tint, so it matches the terrain
 * around it (by day and by night: it is lit like it) and only lifts a hair above it.
 */
function landFloorGeometry(district: District): BufferGeometry {
  const { minX, maxX, minZ, maxZ } = district.bounds;
  const columns = Math.max(1, Math.ceil((maxX - minX) / DISTRICT_SHELL.landFloorStepM));
  const rows = Math.max(1, Math.ceil((maxZ - minZ) / DISTRICT_SHELL.landFloorStepM));
  const tint = new Color(district.shell.floor.color);
  const y = GROUND_Y + DISTRICT_SHELL.floorLift;
  const positions: number[] = [];
  const colors: number[] = [];
  const node = (column: number, row: number) => {
    const x = minX + ((maxX - minX) * column) / columns;
    const z = minZ + ((maxZ - minZ) * row) / rows;
    const color = landColor(x, z, 0, new Color()).multiply(tint);
    positions.push(x, y, z);
    colors.push(color.r, color.g, color.b);
  };
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      // Facing up (+y): corners a (column, row), b (column + 1, row), c (column + 1, row + 1), d (column, row + 1).
      for (const [dc, dr] of [
        [0, 0],
        [0, 1],
        [1, 1],
        [0, 0],
        [1, 1],
        [1, 0],
      ] as const) {
        node(column + dc, row + dr);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, COMPONENTS));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, COMPONENTS));
  geometry.computeVertexNormals();
  return prepare(geometry);
}

/** The floor over the whole district, just above the lawn. */
function floorGeometry(district: District): BufferGeometry {
  if (district.shell.floor.surface === "land") return landFloorGeometry(district);
  const { minX, maxX, minZ, maxZ } = district.bounds;
  const floor = place(quadGeometry(maxX - minX, maxZ - minZ), {
    rotation: { x: -QUARTER_TURN, y: 0, z: 0 },
    position: {
      x: (minX + maxX) * HALF,
      y: GROUND_Y + DISTRICT_SHELL.floorLift,
      z: (minZ + maxZ) * HALF,
    },
  });
  const { surface, color } = district.shell.floor;
  return styled(floor, surface === "paving" ? "paving" : null, color);
}

/** The floor's patches (its paths): flat tops a hair above it, in their own colour. */
function patchGeometries(district: District): BufferGeometry[] {
  const { patches, surface } = district.shell.floor;
  if (!patches) return [];
  const y = GROUND_Y + patches.liftM;
  const textured = surface === "paving" ? "paving" : null;
  const flatAt = (geometry: BufferGeometry, x: number, z: number) =>
    styled(
      place(geometry, { rotation: { x: -QUARTER_TURN, y: 0, z: 0 }, position: { x, y, z } }),
      textured,
      patches.color,
    );
  return [
    ...patches.boxes.map(({ minX, maxX, minZ, maxZ }) =>
      flatAt(quadGeometry(maxX - minX, maxZ - minZ), (minX + maxX) * HALF, (minZ + maxZ) * HALF),
    ),
    ...patches.discs.map(({ x, z, radiusM, segments }) =>
      flatAt(prepare(new CircleGeometry(radiusM, segments)), x, z),
    ),
  ];
}

/** The kerbs along the floor's paths: low blocks of the floor's own surface, without a bottom. */
function kerbGeometries(district: District): BufferGeometry[] {
  const { patches, surface } = district.shell.floor;
  if (!patches?.kerbs) return [];
  const { color, heightM, boxes } = patches.kerbs;
  return boxes.map(({ minX, maxX, minZ, maxZ }) =>
    block({
      size: { x: maxX - minX, y: heightM, z: maxZ - minZ },
      at: { x: (minX + maxX) * HALF, y: GROUND_Y + heightM * HALF, z: (minZ + maxZ) * HALF },
      surface: surface === "paving" ? "paving" : null,
      color,
      omit: ["ny"],
    }),
  );
}

/** The shared material a district's floor is drawn with. */
function floorMaterialOf(surface: District["shell"]["floor"]["surface"], mats: MaterialSet) {
  if (surface === "paving") return mats.paving;
  if (surface === "sand") return mats.sand;
  return mats.flat;
}

/**
 * The shell of a district (docs/adr/0019): its floor, the fence along its outline with gaps at the
 * gates, the gate posts and a name board over each gap. Two meshes at most (floor, timber: the
 * boards are timber too, one draw call less per district), in world coordinates, so the group stays at the origin. Pure: it only needs the shared
 * materials.
 */
export function createDistrictShell(district: District, mats: MaterialSet): Group {
  const group = new Group();
  group.name = `district-shell:${district.id}`;
  // A district over the sea lays no floor: its own deck is the floor (stage 12E).
  if (!district.overWater) {
    const floorMaterial = floorMaterialOf(district.shell.floor.surface, mats);
    const floor = new MeshBatch().add(floorGeometry(district));
    for (const patch of patchGeometries(district)) floor.add(patch);
    for (const kerb of kerbGeometries(district)) floor.add(kerb);
    group.add(floor.toMesh("floor", floorMaterial, { receive: true }));
  }
  const timber = new MeshBatch();
  if (district.shell.fence) {
    for (const run of fenceRuns(district)) addFenceRun(timber, run);
  }
  for (const gate of district.gates) addGate(timber, district, gate);
  if (!timber.isEmpty)
    group.add(timber.toMesh("timber", mats.timber, { cast: true, receive: true }));
  return group;
}
