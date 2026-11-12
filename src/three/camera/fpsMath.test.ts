import { describe, expect, it } from "vitest";

import { ROOM_FPS } from "@/config/interiorRooms";
import { degToRad } from "@/lib/geometry";

import {
  applyLook,
  createMoveKeys,
  createRoomLook,
  easeLook,
  lookDirection,
  lookSettled,
  moveActionOf,
  moveIntent,
  placeLook,
  releaseLook,
  releaseMoveKeys,
  stepFloorWalk,
  stepAutoLook,
  stepKeyTurn,
  syncFloorMotion,
  walksWith,
  type FloorMotion,
} from "./fpsMath";

const LIMIT = degToRad(70);
const SENS = 0.01;
const FACING_BACK = Math.PI;
const walk = ROOM_FPS.walk;
const open = () => true;

function run(
  motion: FloorMotion,
  intent: { forward: number; strafe: number },
  yaw: number,
  seconds: number,
  walkable: (x: number, z: number) => boolean = open,
) {
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) stepFloorWalk(motion, intent, yaw, dt, walk, walkable);
}

describe("applyLook", () => {
  it("turns the view the way the pointer drags", () => {
    const look = createRoomLook(FACING_BACK);
    applyLook(look, 10, 0, SENS, LIMIT);
    // Facing -z, right is +x: the view now leans towards +x.
    expect(lookDirection(look).x).toBeGreaterThan(0);

    const up = createRoomLook(0);
    applyLook(up, 0, -10, SENS, LIMIT);
    expect(up.pitch).toBeGreaterThan(0);
    expect(lookDirection(up).y).toBeGreaterThan(0);
  });

  it("stops tilting at the limit, up and down", () => {
    const look = createRoomLook(0);
    applyLook(look, 0, -100_000, SENS, LIMIT);
    expect(look.pitch).toBeCloseTo(LIMIT);
    applyLook(look, 0, 100_000, SENS, LIMIT);
    expect(look.pitch).toBeCloseTo(-LIMIT);
  });

  it("keeps the heading wrapped", () => {
    const look = createRoomLook(0);
    applyLook(look, 10_000, 0, SENS, LIMIT);
    expect(look.yaw).toBeGreaterThan(-Math.PI - 1e-9);
    expect(look.yaw).toBeLessThanOrEqual(Math.PI);
  });
});

describe("lookDirection", () => {
  it("is a unit vector along the heading", () => {
    expect(lookDirection({ yaw: 0, pitch: 0 })).toEqual({ x: 0, y: 0, z: 1 });
    const back = lookDirection({ yaw: FACING_BACK, pitch: 0 });
    expect(back.z).toBeCloseTo(-1);
    const tilted = lookDirection({ yaw: 1, pitch: 0.5 });
    expect(Math.hypot(tilted.x, tilted.y, tilted.z)).toBeCloseTo(1);
  });
});

describe("keys", () => {
  it("reads W A S D and the arrows by their place on the keyboard", () => {
    expect(moveActionOf("KeyW")).toBe("forward");
    expect(moveActionOf("ArrowUp")).toBe("forward");
    expect(moveActionOf("KeyS")).toBe("back");
    expect(moveActionOf("KeyA")).toBe("left");
    expect(moveActionOf("KeyD")).toBe("right");
    expect(moveActionOf("ArrowLeft")).toBe("turnLeft");
    expect(moveActionOf("ArrowRight")).toBe("turnRight");
    expect(moveActionOf("KeyQ")).toBeNull();
    expect(moveActionOf("Space")).toBeNull();
  });

  it("makes an intent of the keys held; opposite keys cancel", () => {
    const keys = createMoveKeys();
    expect(moveIntent(keys)).toEqual({ forward: 0, strafe: 0 });
    expect(walksWith(keys)).toBe(false);
    keys.forward = true;
    keys.left = true;
    expect(moveIntent(keys)).toEqual({ forward: 1, strafe: -1 });
    keys.back = true;
    expect(moveIntent(keys).forward).toBe(0);
    expect(walksWith(keys)).toBe(true);
    releaseMoveKeys(keys);
    expect(keys).toEqual(createMoveKeys());
  });

  it("turning on the spot does not walk, and the arrows turn the view", () => {
    const keys = createMoveKeys();
    keys.turnLeft = true;
    expect(walksWith(keys)).toBe(false);
    const look = createRoomLook(0);
    stepKeyTurn(look, keys, 90, 1);
    expect(look.yaw).toBeCloseTo(Math.PI / 2);
    keys.turnLeft = false;
    keys.turnRight = true;
    stepKeyTurn(look, keys, 90, 2);
    expect(look.yaw).toBeCloseTo(-Math.PI / 2);
  });
});

describe("stepFloorWalk", () => {
  it("walks forward along the view's heading, up to the top speed", () => {
    const motion: FloorMotion = { x: 0, z: 0, vx: 0, vz: 0 };
    run(motion, { forward: 1, strafe: 0 }, FACING_BACK, 1);

    expect(motion.z).toBeLessThan(-1);
    expect(motion.x).toBeCloseTo(0);
    expect(Math.hypot(motion.vx, motion.vz)).toBeCloseTo(walk.maxSpeedMps);
  });

  it("strafes to the right of the view", () => {
    const motion: FloorMotion = { x: 0, z: 0, vx: 0, vz: 0 };
    run(motion, { forward: 0, strafe: 1 }, FACING_BACK, 0.5);
    // Facing -z, right is +x.
    expect(motion.x).toBeGreaterThan(0.2);
    expect(motion.z).toBeCloseTo(0);
  });

  it("is no faster on a diagonal", () => {
    const motion: FloorMotion = { x: 0, z: 0, vx: 0, vz: 0 };
    run(motion, { forward: 1, strafe: 1 }, 0, 2);
    expect(Math.hypot(motion.vx, motion.vz)).toBeCloseTo(walk.maxSpeedMps);
  });

  it("speeds up and slows down instead of jumping", () => {
    const motion: FloorMotion = { x: 0, z: 0, vx: 0, vz: 0 };
    stepFloorWalk(motion, { forward: 1, strafe: 0 }, 0, 1 / 60, walk, open);
    expect(motion.vz).toBeCloseTo(walk.accelerationMps2 / 60);

    run(motion, { forward: 1, strafe: 0 }, 0, 1);
    stepFloorWalk(motion, { forward: 0, strafe: 0 }, 0, 1 / 60, walk, open);
    expect(motion.vz).toBeCloseTo(walk.maxSpeedMps - walk.decelerationMps2 / 60);
    run(motion, { forward: 0, strafe: 0 }, 0, 1);
    expect(motion.vz).toBe(0);
  });

  it("stops at a wall and slides along it when walking into it at an angle", () => {
    // A wall at z = -1: the floor is z > -1.
    const walkable = (_x: number, z: number) => z > -1;
    const motion: FloorMotion = { x: 0, z: 0, vx: 0, vz: 0 };
    // Facing back and a little to the right: into the wall at an angle.
    run(motion, { forward: 1, strafe: 0 }, FACING_BACK - 0.5, 3, walkable);

    expect(motion.z).toBeGreaterThan(-1);
    expect(motion.z).toBeLessThan(-0.9);
    expect(motion.vz).toBe(0);
    expect(Math.abs(motion.x)).toBeGreaterThan(1);
  });

  it("lets a visitor standing outside the floor move (out of it)", () => {
    const motion: FloorMotion = { x: 0, z: -2, vx: 0, vz: 0 };
    run(motion, { forward: 1, strafe: 0 }, 0, 1, (_x, z) => z > -1);
    expect(motion.z).toBeGreaterThan(-2);
  });

  it("reports whether it moved", () => {
    const motion: FloorMotion = { x: 0, z: 0, vx: 0, vz: 0 };
    expect(stepFloorWalk(motion, { forward: 0, strafe: 0 }, 0, 1 / 60, walk, open)).toBe(false);
    expect(stepFloorWalk(motion, { forward: 1, strafe: 0 }, 0, 1 / 60, walk, open)).toBe(true);
  });
});

describe("easeLook", () => {
  it("eases the view to a heading the short way round, and levels it", () => {
    const look = createRoomLook(degToRad(170));
    look.pitch = 0.4;
    for (let i = 0; i < 120; i += 1) easeLook(look, degToRad(-170), 0, 6, 4, 1 / 60);

    expect(Math.abs(Math.abs(look.yaw) - degToRad(170))).toBeLessThan(0.01);
    expect(look.pitch).toBeCloseTo(0, 2);
  });
});

describe("lookSettled", () => {
  it("is true only at the heading and level", () => {
    const look = createRoomLook(1);
    expect(lookSettled(look, 1)).toBe(true);
    expect(lookSettled(look, 1.1)).toBe(false);
    look.pitch = 0.1;
    expect(lookSettled(look, 1)).toBe(false);
  });
});

describe("stepAutoLook", () => {
  const rates = { autoTurnRate: 6, autoPitchRate: 4 };

  it("goes along with a route walk and finishes the turn at its end", () => {
    const look = createRoomLook(0);
    const character = { moving: true, yaw: 1 };
    for (let i = 0; i < 60; i += 1) stepAutoLook(look, character, null, 0, false, rates, 1 / 60);
    expect(look.yaw).toBeGreaterThan(0.9);

    // Arrived; the character's own turn snapped home already: the view still gets there.
    character.moving = false;
    for (let i = 0; i < 300; i += 1) stepAutoLook(look, character, null, 0, false, rates, 1 / 60);
    expect(look.yaw).toBeCloseTo(1, 2);
    expect(look.steer).toBeNull();
  });

  it("is there at once under reduced motion", () => {
    const look = createRoomLook(0);
    stepAutoLook(look, { moving: false, yaw: 0 }, 2, 0, true, rates, 1 / 60);
    expect(look.yaw).toBe(2);
  });

  it("leaves a view the visitor turned alone until the next route walk", () => {
    const look = createRoomLook(0);
    const walking = { moving: true, yaw: 2 };
    releaseLook(look);
    stepAutoLook(look, walking, null, 0, false, rates, 1);
    expect(look.yaw).toBe(0);
    expect(look.steer).toBeNull();
    // Nor the turn at the end of that walk.
    stepAutoLook(look, { moving: false, yaw: 2 }, 2, 0, false, rates, 1);
    expect(look.yaw).toBe(0);

    // A new route: the view goes along again.
    stepAutoLook(look, walking, null, 1, false, rates, 1);
    expect(look.yaw).toBeGreaterThan(1);
  });

  it("leaves a dragged view alone, and a resting one too", () => {
    const look = createRoomLook(0);
    look.dragging = true;
    stepAutoLook(look, { moving: true, yaw: 2 }, null, 0, false, rates, 1);
    expect(look.yaw).toBe(0);

    const resting = createRoomLook(0.5);
    stepAutoLook(resting, { moving: false, yaw: 2 }, null, 0, false, rates, 1);
    expect(resting.yaw).toBe(0.5);
  });
});

describe("placeLook and syncFloorMotion", () => {
  it("face the view at once and bring the key walk to where the character is", () => {
    const look = createRoomLook(0);
    look.pitch = 0.3;
    look.steer = 1;
    placeLook(look, 2);
    expect(look).toMatchObject({ yaw: 2, pitch: 0, steer: null });

    const motion: FloorMotion = { x: 0, z: 0, vx: 1, vz: 1 };
    syncFloorMotion(motion, 3, 4, false);
    expect(motion).toEqual({ x: 3, z: 4, vx: 1, vz: 1 });
    syncFloorMotion(motion, 3, 4, true);
    expect(motion).toEqual({ x: 3, z: 4, vx: 0, vz: 0 });
  });
});
