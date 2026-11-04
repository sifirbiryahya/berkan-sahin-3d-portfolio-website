import { CircleGeometry, Color, Group, LatheGeometry, Vector2 } from "three";

import { BUILDER_COLORS, FOUNTAIN_BUILD as F } from "@/config/builders";
import { FOUNTAIN } from "@/config/world";

import { paint, paintBy, prepare } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import { place } from "@/three/geometry/shapes";
import { applyWorldUV } from "@/three/geometry/uv";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import { surfaceUV } from "@/three/materials/surfaces";

/**
 * The outline of the whole fountain, bottom to top as (radius, height) pairs, turned about the
 * vertical axis. Going up the outside and down the inside keeps every face looking outwards.
 */
function profile(): Vector2[] {
  const { basinRadius: radius, rimHeight, pillarHeight: top } = FOUNTAIN;
  const bowlTop = F.bowl.y + F.bowl.height;
  const points: [number, number][] = [
    [radius + F.step.extraRadius, 0],
    [radius + F.step.extraRadius, F.step.height],
    [radius, F.step.height],
    [radius, rimHeight],
    [radius - F.wallThickness, rimHeight],
    [radius - F.wallThickness, F.floorHeight],
    [F.column.radius * 2, F.floorHeight],
    [F.column.radius, F.floorHeight + F.column.flareHeight],
    [F.column.radius, F.bowl.y],
    [F.bowl.radius, bowlTop],
    [F.bowl.radius - F.bowl.wallThickness, bowlTop],
    [F.upperColumn.radius, F.bowl.y + F.bowl.height / 2],
    [F.upperColumn.radius, top - F.upperColumn.finialHeight],
    [F.upperColumn.finialRadius, top - F.upperColumn.finialHeight],
    [0, top],
  ];
  return points.map(([r, y]) => new Vector2(r, y));
}

const light = new Color(F.stone);
const dark = new Color(F.stoneDark);

/** The central fountain: stepped basin, column, upper bowl and finial, and a disc of water. */
export function createFountain(mats: MaterialSet): Group {
  const { tileSizeM, aspect } = surfaceUV("stone");
  const lathe = prepare(new LatheGeometry(profile(), F.segments));
  // Lathe normals are averaged across the profile's sharp corners (rims look rounded and dark);
  // flat facet normals suit the low-poly look and keep every edge crisp.
  lathe.computeVertexNormals();
  applyWorldUV(lathe, tileSizeM, aspect);
  // Darker at the foot, lighter towards the top.
  paintBy(lathe, (position, out) =>
    out.lerpColors(dark, light, Math.min(1, position.y / FOUNTAIN.pillarHeight)),
  );

  const waterRadius = FOUNTAIN.basinRadius - F.wallThickness;
  const water = place(prepare(new CircleGeometry(waterRadius, F.segments)), {
    position: { x: 0, y: FOUNTAIN.rimHeight - F.waterDepth, z: 0 },
    rotation: { x: -Math.PI / 2, y: 0, z: 0 },
  });

  const group = new Group();
  group.name = "fountain";
  group.add(
    new MeshBatch().add(lathe).toMesh("stone", mats.stone, { cast: true, receive: true }),
    new MeshBatch().add(paint(water, BUILDER_COLORS.water)).toMesh("water", mats.flat, {
      receive: true,
    }),
  );
  return group;
}
