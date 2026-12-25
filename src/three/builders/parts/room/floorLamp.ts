import { BUILDER_COLORS } from "@/config/builders";
import { ROOM_PROPS } from "@/config/rooms";

import { ROOM_ANCHORS, type RoomKit } from "./kit";

const HALF = 2;

/** A short round piece on the lamp's axis, its foot at height `y`; returns the height of its top. */
function turned(
  kit: RoomKit,
  batch: "flat" | "timber",
  y: number,
  height: number,
  radius: number,
  color: string,
  topRadius = radius,
): number {
  kit.cylinder(batch, {
    radiusTop: topRadius,
    radiusBottom: radius,
    height,
    segments: ROOM_PROPS.floorLantern.segments,
    at: { x: 0, y, z: 0 },
    color,
  });
  return y + height;
}

/**
 * A standing lamp on the floor at the item's centre: a turned foot in steps, a slim brass post with
 * collars and a dark wood grip, and a lantern head, a glowing bulb caged between two brass rims
 * under a pointed dark cap. Its light is where the bulb is.
 */
export function addFloorLantern(kit: RoomKit): void {
  const { foot, post, grip, collar, socket, neck, rim, cage, bulb, cap, knob, brass, wood, metal } =
    ROOM_PROPS.floorLantern;
  let y = 0;
  for (const step of foot) {
    const ofWood = step.of === "wood";
    y = turned(
      kit,
      ofWood ? "timber" : "flat",
      y,
      step.height,
      step.radius,
      ofWood ? wood : brass,
      step.top,
    );
  }

  const postTop = y + post.height;
  turned(kit, "flat", y, post.height, post.radius, brass);
  turned(kit, "timber", grip.y, grip.height, grip.radius, wood);
  for (const at of collar.at) turned(kit, "flat", at, collar.height, collar.radius, brass);

  const socketTop = turned(kit, "flat", postTop, socket.height, socket.radius, brass);
  const cageFoot = turned(kit, "flat", socketTop, rim.height, rim.radius, brass);
  turned(kit, "flat", cageFoot, neck.height, neck.radius, metal);
  for (let i = 0; i < cage.bars; i += 1) {
    const angle = (i / cage.bars) * Math.PI * HALF;
    kit.box("flat", {
      size: { x: cage.barWidth, y: cage.height, z: cage.barWidth },
      at: {
        x: Math.cos(angle) * cage.radius,
        y: cageFoot + cage.height / HALF,
        z: Math.sin(angle) * cage.radius,
      },
      rotation: { x: 0, y: -angle, z: 0 },
      color: brass,
    });
  }

  const light = { x: 0, y: cageFoot + neck.height + bulb.radius * bulb.stretch, z: 0 };
  kit.sphere("glass", {
    radius: bulb.radius,
    detail: bulb.detail,
    at: light,
    scale: { x: 1, y: bulb.stretch, z: 1 },
    color: BUILDER_COLORS.glow,
  });
  kit.anchor(ROOM_ANCHORS.lamp, light);

  const capFoot = turned(kit, "flat", cageFoot + cage.height, rim.height, rim.radius, brass);
  const capTop = turned(kit, "flat", capFoot, cap.height, cap.radius, metal, knob.radius);
  kit.sphere("flat", {
    radius: knob.radius,
    detail: 0,
    at: { x: 0, y: capTop + knob.radius / HALF, z: 0 },
    color: brass,
  });
}
