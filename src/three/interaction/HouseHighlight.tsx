import { useEffect, useMemo } from "react";
import { BackSide, Group, Mesh, MeshBasicMaterial, type Object3D } from "three";

import { INTERACTION } from "@/config/interaction";
import { HOUSES, type HouseId } from "@/config/routes";
import { highlightedHouse, useInteractionStore } from "@/store/interaction";

import { houseGroupName, MESH_NAMES } from "../builders/contract";

/** The door has its own motion; the outline follows the fixed body only. */
const OUTLINED_MESHES: readonly string[] = MESH_NAMES.filter((name) => name !== "door");
const OUTLINE_NAME = "house-outline";

/**
 * An outline hull for one house: the house's own merged meshes drawn again with their back faces,
 * pushed out along their vertex normals by a fixed width (so the rim is the same everywhere on the house, unlike a uniform scale), in the highlight colour. Only the rim that sticks out past the real silhouette
 * shows. The geometry is shared with the house (nothing is copied); the group is created hidden
 * and shown for the house under the pointer or with focus, so it costs nothing the rest of the time.
 */
function createOutline(house: Object3D, material: MeshBasicMaterial): Group {
  const outline = new Group();
  outline.name = OUTLINE_NAME;
  outline.visible = false;
  for (const name of OUTLINED_MESHES) {
    const mesh = house.getObjectByName(name);
    if (mesh instanceof Mesh) outline.add(new Mesh(mesh.geometry, material));
  }
  return outline;
}

/** Back faces in the highlight colour, inflated along the vertex normal in the vertex shader. */
function createOutlineMaterial(): MeshBasicMaterial {
  const material = new MeshBasicMaterial({
    color: INTERACTION.outline.color,
    side: BackSide,
    opacity: INTERACTION.outline.opacity,
    fog: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.outlineWidth = { value: INTERACTION.outline.widthM };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float outlineWidth;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ntransformed += normalize(normal) * outlineWidth;",
      );
  };
  material.customProgramCacheKey = () => "house-outline";
  return material;
}

function showOnly(outlines: ReadonlyMap<HouseId, Group>, id: HouseId | null): void {
  for (const [houseId, outline] of outlines) outline.visible = houseId === id;
}

/**
 * Lights up the house the pointer is over, or whose label or bar entry has keyboard focus
 * (docs/adr/0009). The state comes from `store/interaction`, so the 3D house, its label and its bar
 * entry always agree.
 */
export function HouseHighlight({ world }: { world: Group }) {
  const highlighted = useInteractionStore(highlightedHouse);
  const material = useMemo(() => createOutlineMaterial(), []);

  const outlines = useMemo(() => {
    const created = new Map<HouseId, Group>();
    for (const house of HOUSES) {
      const object = world.getObjectByName(houseGroupName(house.id));
      if (object) created.set(house.id, createOutline(object, material));
    }
    return created;
  }, [world, material]);

  useEffect(() => {
    for (const [id, outline] of outlines) world.getObjectByName(houseGroupName(id))?.add(outline);
    return () => {
      for (const [id, outline] of outlines) {
        world.getObjectByName(houseGroupName(id))?.remove(outline);
      }
    };
  }, [world, outlines]);

  useEffect(() => {
    showOnly(outlines, highlighted);
  }, [outlines, highlighted]);

  useEffect(() => () => material.dispose(), [material]);

  return null;
}
