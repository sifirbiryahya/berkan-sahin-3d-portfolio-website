import { CircleGeometry, Color, Group, LatheGeometry, Vector2, type BufferGeometry } from "three";

import { BUILDER_COLORS, FOUNTAIN_BUILD as F } from "@/config/builders";
import { FOUNTAIN_JETS } from "@/config/flora";
import { SQUARE_MODELS } from "@/config/models";
import { FOUNTAIN } from "@/config/world";

import { paint, paintBy, prepare } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import { coneGeometry, cylinderGeometry, place } from "@/three/geometry/shapes";
import { applyWorldUV } from "@/three/geometry/uv";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { ModelSet } from "@/three/models/modelSet";
import { surfaceUV } from "@/three/materials/surfaces";

import { styled } from "./parts/style";

/**
 * The outline of the whole fountain, bottom to top as (radius, height) pairs, turned about the
 * vertical axis. Going up the outside and down the inside keeps every face looking outwards.
 */
function profile(withBasin: boolean): Vector2[] {
  const { basinRadius: radius, rimHeight, pillarHeight: top } = FOUNTAIN;
  const bowlTop = F.bowl.y + F.bowl.height;
  // The baked basin model brings its own steps, wall and floor: then only the column starts here.
  const floor = withBasin ? F.basinModel.floorHeight : F.floorHeight;
  const basin: [number, number][] = withBasin
    ? []
    : [
        [radius + F.step.extraRadius, 0],
        [radius + F.step.extraRadius, F.step.height],
        [radius, F.step.height],
        [radius, rimHeight],
        [radius - F.wallThickness, rimHeight],
        [radius - F.wallThickness, F.floorHeight],
      ];
  const points: [number, number][] = [
    ...basin,
    [F.column.radius * 2, floor],
    [F.column.radius, floor + F.column.flareHeight],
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

const WATER = new Color(FOUNTAIN_JETS.color);
const WATER_TIP = new Color(FOUNTAIN_JETS.colorLight);

/** Name of the mesh the jets live in (animated by the scene: it pulses a little). */
export const FOUNTAIN_JETS_MESH = "jets";

/** A thin pyramid from the point (r0, y0) to (r1, y1) in the radial plane, turned by `angle` about y. */
function waterSegment(
  from: { r: number; y: number },
  to: { r: number; y: number },
  angle: number,
): BufferGeometry {
  const { arcs } = FOUNTAIN_JETS;
  const length = Math.hypot(to.r - from.r, to.y - from.y);
  const segment = cylinderGeometry(
    arcs.radius * arcs.tipShare,
    arcs.radius,
    length,
    arcs.segments,
    true,
  );
  place(segment, {
    position: { x: from.r, y: from.y, z: 0 },
    rotation: { x: 0, y: 0, z: Math.atan2(-(to.r - from.r), to.y - from.y) },
  });
  place(segment, { rotation: { x: 0, y: angle, z: 0 } });
  return paintBy(segment, (position, out) =>
    out.copy(WATER).lerp(WATER_TIP, Math.min(1, Math.max(0, position.y / FOUNTAIN.pillarHeight))),
  );
}

/** The water of the jets: a tall central spout and arcs falling from the upper bowl into the basin. */
function jetsGeometry(): BufferGeometry[] {
  const { centre, arcs, color } = FOUNTAIN_JETS;
  const parts: BufferGeometry[] = [
    styled(
      place(coneGeometry(centre.radius, centre.height, centre.segments), {
        position: { x: 0, y: FOUNTAIN.pillarHeight - centre.radius, z: 0 },
      }),
      null,
      color,
    ),
  ];
  for (let i = 0; i < arcs.count; i += 1) {
    const angle = (i / arcs.count) * Math.PI * 2;
    parts.push(
      waterSegment(arcs.start, arcs.peak, angle),
      waterSegment(arcs.peak, arcs.end, angle),
    );
  }
  return parts;
}

/** Stone knobs on the basin rim (merged into the stone mesh). */
function rimKnobs(): BufferGeometry[] {
  const { knobs, stone } = FOUNTAIN_JETS.rim;
  const ringRadius = FOUNTAIN.basinRadius - F.wallThickness / 2;
  return Array.from({ length: knobs.count }, (_, i) => {
    const angle = (i / knobs.count) * Math.PI * 2;
    return styled(
      place(cylinderGeometry(knobs.radius, knobs.radius, knobs.height, knobs.segments), {
        position: {
          x: Math.cos(angle) * ringRadius,
          y: FOUNTAIN.rimHeight,
          z: Math.sin(angle) * ringRadius,
        },
      }),
      "stone",
      stone,
    );
  });
}

const light = new Color(F.stone);
const dark = new Color(F.stoneDark);

/**
 * The central fountain: stepped basin with knobs on the rim, column, upper bowl and finial, a disc
 * of water and the water jets (a spout and falling arcs).
 */
export function createFountain(mats: MaterialSet, models?: ModelSet): Group {
  const basinModel = models?.has(SQUARE_MODELS.fountainBasin) ? models : null;
  const { tileSizeM, aspect } = surfaceUV("stone");
  const lathe = prepare(new LatheGeometry(profile(basinModel !== null), F.segments));
  // Lathe normals are averaged across the profile's sharp corners (rims look rounded and dark);
  // flat facet normals suit the low-poly look and keep every edge crisp.
  lathe.computeVertexNormals();
  applyWorldUV(lathe, tileSizeM, aspect);
  // Darker at the foot, lighter towards the top.
  paintBy(lathe, (position, out) =>
    out.lerpColors(dark, light, Math.min(1, position.y / FOUNTAIN.pillarHeight)),
  );

  const waterRadius = basinModel
    ? F.basinModel.waterRadius
    : FOUNTAIN.basinRadius - F.wallThickness;
  const waterY = basinModel ? F.basinModel.waterY : FOUNTAIN.rimHeight - F.waterDepth;
  const water = place(prepare(new CircleGeometry(waterRadius, F.segments)), {
    position: { x: 0, y: waterY, z: 0 },
    rotation: { x: -Math.PI / 2, y: 0, z: 0 },
  });

  const group = new Group();
  group.name = "fountain";
  if (basinModel) {
    group.add(
      new MeshBatch()
        .add(basinModel.geometryOf(SQUARE_MODELS.fountainBasin))
        .toMesh("basin", mats.flat, { cast: true, receive: true }),
    );
  }
  group.add(
    (basinModel ? [] : rimKnobs())
      .reduce((batch, knob) => batch.add(knob), new MeshBatch().add(lathe))
      .toMesh("stone", mats.stone, { cast: true, receive: true }),
    new MeshBatch().add(paint(water, BUILDER_COLORS.water)).toMesh("water", mats.flat, {
      receive: true,
    }),
    jetsGeometry()
      .reduce((batch, part) => batch.add(part), new MeshBatch())
      .toMesh(FOUNTAIN_JETS_MESH, mats.flat),
  );
  return group;
}
