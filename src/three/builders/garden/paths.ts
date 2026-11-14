import { GARDEN_PATHS, bridgeBox, type PathDisc, type PathStrip } from "@/config/garden";

import { disc } from "../flowers/parts";
import type { GardenBatches } from "./batches";
import { flatQuad, stoneBlock } from "./parts";

const TAU = Math.PI * 2;
const HALF = 0.5;
/** Edges that meet within this distance count as touching. */
const TOUCH = 1e-6;

/** A stretch along one axis. */
interface Run {
  from: number;
  to: number;
}

/** What is left of `run` once `cuts` are taken out. */
function without(run: Run, cuts: readonly Run[]): Run[] {
  let left: Run[] = [run];
  for (const cut of cuts) {
    left = left.flatMap((piece) => {
      if (cut.to <= piece.from || cut.from >= piece.to) return [piece];
      const pieces: Run[] = [];
      if (cut.from > piece.from) pieces.push({ from: piece.from, to: cut.from });
      if (cut.to < piece.to) pieces.push({ from: cut.to, to: piece.to });
      return pieces;
    });
  }
  return left;
}

/** A kerb along one long side of a strip: at `fixed` across, from `from` to `to` along. */
interface Side {
  alongX: boolean;
  fixed: number;
  run: Run;
}

function longSides(strip: PathStrip): Side[] {
  const alongX = strip.maxX - strip.minX >= strip.maxZ - strip.minZ;
  return alongX
    ? [strip.minZ, strip.maxZ].map((fixed) => ({
        alongX,
        fixed,
        run: { from: strip.minX, to: strip.maxX },
      }))
    : [strip.minX, strip.maxX].map((fixed) => ({
        alongX,
        fixed,
        run: { from: strip.minZ, to: strip.maxZ },
      }));
}

/** The parts of a kerb line that lie inside another path (the kerb stops where paths meet). */
function cutsFor(side: Side, owner: PathStrip): Run[] {
  const cuts: Run[] = [];
  // The bridge deck is part of the path (its rails stand where the kerb would).
  const others = [...GARDEN_PATHS.strips, { id: "bridge", ...bridgeBox() }];
  for (const other of others) {
    if (other.id === owner.id) continue;
    const across = side.alongX ? [other.minZ, other.maxZ] : [other.minX, other.maxX];
    if (side.fixed < (across[0] ?? 0) - TOUCH || side.fixed > (across[1] ?? 0) + TOUCH) continue;
    cuts.push(
      side.alongX ? { from: other.minX, to: other.maxX } : { from: other.minZ, to: other.maxZ },
    );
  }
  for (const round of GARDEN_PATHS.discs) {
    const middle = side.alongX ? round.center.x : round.center.z;
    const offset = Math.abs(side.fixed - (side.alongX ? round.center.z : round.center.x));
    if (offset >= round.radius) continue;
    const half = Math.sqrt(round.radius ** 2 - offset ** 2);
    cuts.push({ from: middle - half, to: middle + half });
  }
  return cuts;
}

/** Is a ground point inside a strip (not just on its edge)? */
function insideStrip(strip: PathStrip, x: number, z: number): boolean {
  return (
    x > strip.minX + TOUCH &&
    x < strip.maxX - TOUCH &&
    z > strip.minZ + TOUCH &&
    z < strip.maxZ - TOUCH
  );
}

/**
 * The straight kerbs along the long sides of the strips (not where another path crosses). A kerb
 * stands on the floor and is as much taller as the gravel lies above it, so it shows its height
 * over the gravel and there is no slit under it.
 */
function addStripKerbs(batches: GardenBatches): void {
  const { kerb } = GARDEN_PATHS;
  let blocks = 0;
  for (const strip of GARDEN_PATHS.strips) {
    if (!strip.kerb) continue;
    for (const side of longSides(strip)) {
      for (const piece of without(side.run, cutsFor(side, strip))) {
        const length = piece.to - piece.from;
        if (length < kerb.minLength) continue;
        const middle = (piece.from + piece.to) * HALF;
        batches.stone.add(
          stoneBlock(
            side.alongX
              ? { x: length, y: kerb.height + GARDEN_PATHS.lift, z: kerb.width }
              : { x: kerb.width, y: kerb.height + GARDEN_PATHS.lift, z: length },
            side.alongX ? { x: middle, z: side.fixed } : { x: side.fixed, z: middle },
            0,
            blocks % 2 === 0 ? kerb.color : kerb.colorDark,
          ),
        );
        blocks += 1;
      }
    }
  }
}

/** The kerb round a round patch: short blocks along its edge, left out where a strip enters. */
function addRingKerb(batches: GardenBatches, round: PathDisc): void {
  const { kerb, ringBlockLength, ringOverlap } = GARDEN_PATHS;
  const count = Math.ceil((TAU * round.radius) / ringBlockLength);
  const at = (angle: number) => ({
    x: round.center.x + Math.cos(angle) * round.radius,
    z: round.center.z + Math.sin(angle) * round.radius,
  });
  const step = TAU / count;
  for (let i = 0; i < count; i += 1) {
    const start = at(i * step);
    const middle = at((i + HALF) * step);
    const end = at((i + 1) * step);
    const crossed = [start, middle, end].some((point) =>
      GARDEN_PATHS.strips.some((strip) => insideStrip(strip, point.x, point.z)),
    );
    if (crossed) continue;
    const length = Math.hypot(end.x - start.x, end.z - start.z) * ringOverlap;
    batches.stone.add(
      stoneBlock(
        { x: length, y: kerb.height + GARDEN_PATHS.lift, z: kerb.width },
        middle,
        Math.atan2(-(end.z - start.z), end.x - start.x),
        i % 2 === 0 ? kerb.color : kerb.colorDark,
      ),
    );
  }
}

/**
 * The gravel paths of the garden (docs/adr/0019, 12B addendum) in steps: flat sheets of one colour
 * just above the floor (strips, and round patches), then the stone kerbs along them.
 */
export function pathSteps(batches: GardenBatches): (() => void)[] {
  const { lift, color } = GARDEN_PATHS;
  return [
    () => {
      for (const strip of GARDEN_PATHS.strips) {
        batches.flat.add(flatQuad(strip, strip.lift ?? lift, strip.color ?? color));
      }
      for (const round of GARDEN_PATHS.discs) {
        const patch = disc(round.radius, round.segments, lift, color);
        batches.flat.add(patch.translate(round.center.x, 0, round.center.z));
      }
    },
    () => {
      for (const round of GARDEN_PATHS.discs) addRingKerb(batches, round);
    },
    () => addStripKerbs(batches),
  ];
}
