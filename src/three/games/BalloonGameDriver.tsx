import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { InstancedMesh, Matrix4, Mesh, Quaternion, Vector3 } from "three";

import { CHARACTER } from "@/config/character";
import { BALLOON_COUNT } from "@/config/lunapark/balloonRules";
import { BALLOON_BEARS, BALLOON_STALL, BALLOON_WALL } from "@/config/lunapark/balloonStall";
import { LUNAPARK_NAMES } from "@/config/lunapark/names";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import { degToRad, type Vec3 } from "@/lib/geometry";
import { useBalloonGameStore } from "@/store/balloonGame";

import { startGesture } from "../character/gesture";
import type { PlayerSim } from "../character/playerSim";
import { useReducedMotion } from "../core/useReducedMotion";
import type { SquareLife } from "../life/squareLife";
import type { DistrictState } from "../world/districtState";
import { balloonMiddle, balloonSize, dartPose, stepWall } from "./balloonWall";

export interface BalloonGameDriverProps {
  life: SquareLife;
  sim: PlayerSim;
  /** The districts built so far: the stall stands in the fun fair, built after the square. */
  districts: DistrictState;
  /** The square is on the screen (a room pauses it). */
  active: boolean;
}

interface Pieces {
  balloons: InstancedMesh | null;
  dart: Mesh | null;
  bears: InstancedMesh | null;
}

const NO_PIECES: Pieces = { balloons: null, dart: null, bears: null };

function findPieces(districts: DistrictState): Pieces {
  const group = districts.groups.get("lunapark");
  const balloons = group?.getObjectByName(LUNAPARK_NAMES.balloons);
  const dart = group?.getObjectByName(LUNAPARK_NAMES.dart);
  const bears = group?.getObjectByName(LUNAPARK_NAMES.prizes);
  return {
    balloons: balloons instanceof InstancedMesh ? balloons : null,
    dart: dart instanceof Mesh ? dart : null,
    bears: bears instanceof InstancedMesh ? bears : null,
  };
}

const STALL = new Matrix4()
  .makeRotationY(degToRad(BALLOON_STALL.yawDeg))
  .setPosition(BALLOON_STALL.x, 0, BALLOON_STALL.z);
const matrix = new Matrix4();
const place = new Vector3();
const size = new Vector3();
const turn = new Quaternion();
const NO_TURN = new Quaternion();
const FORWARD = new Vector3(0, 0, 1);
const middle: Vec3 = { x: 0, y: 0, z: 0 };
const way: Vec3 = { x: 0, y: 0, z: 0 };
const wayVector = new Vector3();

function drawBalloons(mesh: InstancedMesh, life: SquareLife): void {
  const { scale, middleM } = BALLOON_WALL.balloon;
  for (let index = 0; index < BALLOON_COUNT; index += 1) {
    balloonMiddle(index, life.balloons, middle);
    const share = balloonSize(index, life.balloons);
    // The model stands on its knot; it bursts about its middle.
    place.set(middle.x, middle.y - middleM * share, middle.z);
    size.set(scale.x * share, scale.y * share, scale.z * share);
    mesh.setMatrixAt(index, matrix.compose(place, NO_TURN, size).premultiply(STALL));
  }
  mesh.instanceMatrix.needsUpdate = true;
}

function drawDart(mesh: Mesh, life: SquareLife): void {
  mesh.visible = dartPose(life.balloons, middle, way);
  if (!mesh.visible) return;
  place.set(middle.x, middle.y, middle.z);
  turn.setFromUnitVectors(FORWARD, wayVector.set(way.x, way.y, way.z).normalize());
  mesh.matrix.compose(place, turn, size.set(1, 1, 1)).premultiply(STALL);
}

function showBears(mesh: InstancedMesh, wins: number): void {
  mesh.count = Math.min(wins, BALLOON_BEARS.won.places.length);
  mesh.visible = mesh.count > 0;
}

/**
 * The balloon game in the scene (stage 18, docs/adr/0020): it opens the game when the character
 * stands at the stall and closes it when it leaves, lets the game's seconds pass, throws the darts
 * the game has counted (the character's arm, the dart in the air, the balloon that bursts), slides
 * the rows and puts a bear in front of the stall for every win. Nothing is written while nobody
 * plays, and nothing is allocated per frame.
 */
export function BalloonGameDriver({ life, sim, districts, active }: BalloonGameDriverProps) {
  const reducedMotion = useReducedMotion();
  const seenRevision = useRef(-1);
  const pieces = useRef<Pieces>(NO_PIECES);
  const secondS = useRef(0);
  /** The balloons must be drawn once more (a new mesh, the game was left). */
  const stale = useRef(true);

  useEffect(() => () => useBalloonGameStore.getState().leave(), []);

  useFrame((_, delta) => {
    if (seenRevision.current !== districts.revision) {
      seenRevision.current = districts.revision;
      pieces.current = findPieces(districts);
      stale.current = true;
    }
    if (!active) return;
    const dt = Math.min(delta, MAX_FRAME_DT_S);
    const store = useBalloonGameStore.getState();
    const playing = sim.activity.kind === "playing";
    if (playing !== store.open) {
      if (playing) store.enter();
      else store.leave();
      secondS.current = 0;
      stale.current = true;
    }
    const { game } = useBalloonGameStore.getState();
    // No clock while the stall is being built again (the quality was changed).
    if (game.phase === "playing" && pieces.current.balloons !== null) {
      secondS.current += dt;
      if (secondS.current >= 1) {
        secondS.current -= 1;
        store.passSecond();
      }
    } else {
      secondS.current = 0;
    }
    const wall = life.balloons;
    const thrown = game.shot.count > wall.seenShot;
    if (thrown && !reducedMotion) {
      startGesture(
        sim.gesture,
        "throw",
        performance.now(),
        CHARACTER.pose.gestures.throw.durationMs,
      );
    }
    const settled = !playing && wall.slideShare === 0 && wall.dart.flownS < 0;
    if (settled && !stale.current && !thrown && game.shot.count === wall.seenShot) return;
    stepWall(wall, game.shot, playing && game.phase === "playing", dt, reducedMotion);
    stale.current = false;
    const { balloons, dart, bears } = pieces.current;
    if (balloons) drawBalloons(balloons, life);
    if (dart) drawDart(dart, life);
    // The bear comes when the last dart has landed.
    if (bears && wall.dart.flownS < 0) showBears(bears, game.wins);
  }, FRAME_PRIORITY.life);

  return null;
}
