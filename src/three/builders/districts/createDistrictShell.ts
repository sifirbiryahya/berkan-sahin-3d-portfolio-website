import { Group, type BufferGeometry } from "three";

import { BUILDER_COLORS } from "@/config/builders";
import { DISTRICT_SHELL, gatePose, type District, type DistrictGate } from "@/config/districts";
import { FENCE } from "@/config/props";
import { GROUND_Y } from "@/config/world";

import { MeshBatch } from "@/three/geometry/batch";
import { place, quadGeometry } from "@/three/geometry/shapes";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import { block, styled } from "../parts/style";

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

/** The two tall posts of a gate (timber) and the name board over its gap (planks). */
function addGate(timber: MeshBatch, boards: MeshBatch, district: District, gate: DistrictGate) {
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
  boards.add(
    block({
      size: alongX
        ? { x: span, y: board.height, z: board.thickness }
        : { x: board.thickness, y: board.height, z: span },
      at: {
        x: point.x,
        y: GROUND_Y + gatePost.height - board.belowTop - board.height * HALF,
        z: point.z,
      },
      surface: "planks",
      color: board.color,
    }),
  );
}

/** The floor over the whole district, just above the lawn. */
function floorGeometry(district: District): BufferGeometry {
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

/**
 * The shell of a district (docs/adr/0019): its floor, the fence along its outline with gaps at the
 * gates, the gate posts and a name board over each gap. Three meshes at most (floor, timber,
 * planks), in world coordinates, so the group stays at the origin. Pure: it only needs the shared
 * materials.
 */
export function createDistrictShell(district: District, mats: MaterialSet): Group {
  const group = new Group();
  group.name = `district-shell:${district.id}`;
  const floorMaterial = district.shell.floor.surface === "paving" ? mats.paving : mats.flat;
  group.add(
    new MeshBatch().add(floorGeometry(district)).toMesh("floor", floorMaterial, { receive: true }),
  );
  const timber = new MeshBatch();
  const boards = new MeshBatch();
  if (district.shell.fence) {
    for (const run of fenceRuns(district)) addFenceRun(timber, run);
  }
  for (const gate of district.gates) addGate(timber, boards, district, gate);
  if (!timber.isEmpty)
    group.add(timber.toMesh("timber", mats.timber, { cast: true, receive: true }));
  if (!boards.isEmpty)
    group.add(boards.toMesh("planks", mats.planks, { cast: true, receive: true }));
  return group;
}
