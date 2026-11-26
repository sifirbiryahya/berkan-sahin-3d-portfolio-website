import { NoColorSpace, SRGBColorSpace, Texture, RepeatWrapping } from "three";
import { describe, expect, it, vi } from "vitest";

import { TEXTURES } from "@/config/materials";

import {
  allMaterials,
  createFlatMaterialSet,
  createMaterialSet,
  disposeMaterialSet,
} from "./createMaterialSet";
import { SURFACE_TEXTURE, surfaceUV, type SurfaceName } from "./surfaces";
import { configureTexture, listTextureFiles } from "./textures";

describe("createFlatMaterialSet", () => {
  it("has no textures at all and reads vertex colours everywhere", () => {
    const set = createFlatMaterialSet();
    for (const material of allMaterials(set)) {
      // The night pool is a shader of its own: it reads per-instance attributes, not vertex colours.
      if (material === set.nightPool) continue;
      expect(material.vertexColors).toBe(true);
      if ("map" in material) expect(material.map).toBeNull();
      if ("normalMap" in material) expect(material.normalMap).toBeNull();
    }
  });

  it("uses the constant roughness of each texture set", () => {
    const set = createFlatMaterialSet();
    expect(set.paving.roughness).toBe(TEXTURES.paving.roughness);
    expect(set.roof.roughness).toBe(TEXTURES.roof.roughness);
    expect(set.timber.roughness).toBe(TEXTURES.planks.roughness);
  });

  it("is a set of distinct shared instances", () => {
    const materials = allMaterials(createFlatMaterialSet());
    expect(new Set(materials).size).toBe(materials.length);
  });
});

describe("createMaterialSet", () => {
  it("assigns the maps it is given and sets a normal map only when provided", () => {
    const pavingColor = new Texture();
    const pavingNormal = new Texture();
    const planks = new Texture();
    const set = createMaterialSet({
      paving: { color: pavingColor, normal: pavingNormal },
      planks: { color: planks },
    });
    expect(set.paving.map).toBe(pavingColor);
    expect(set.paving.normalMap).toBe(pavingNormal);
    // Stone reuses the paving pack, timber the planks pack.
    expect(set.stone.map).toBe(pavingColor);
    expect(set.timber.map).toBe(planks);
    expect(set.timber.normalMap).toBeNull();
    expect(set.roof.map).toBeNull();
  });

  it("disposeMaterialSet disposes the materials but not the textures", () => {
    const color = new Texture();
    const textureSpy = vi.spyOn(color, "dispose");
    const set = createMaterialSet({ plaster: { color } });
    const spy = vi.spyOn(set.plaster, "dispose");
    disposeMaterialSet(set);
    expect(spy).toHaveBeenCalled();
    expect(textureSpy).not.toHaveBeenCalled();
  });
});

describe("texture helpers", () => {
  it("configureTexture sets colour space, wrapping and anisotropy", () => {
    const color = configureTexture(new Texture(), "color", 4);
    expect(color.colorSpace).toBe(SRGBColorSpace);
    expect(color.wrapS).toBe(RepeatWrapping);
    expect(color.wrapT).toBe(RepeatWrapping);
    expect(color.anisotropy).toBe(4);
    expect(configureTexture(new Texture(), "normal", 1).colorSpace).toBe(NoColorSpace);
  });

  it("lists every texture file, normal maps only on request", () => {
    const withNormals = listTextureFiles(true);
    const withoutNormals = listTextureFiles(false);
    expect(withoutNormals.every((file) => file.role === "color")).toBe(true);
    expect(withoutNormals).toHaveLength(Object.keys(TEXTURES).length);
    expect(
      withNormals
        .filter((file) => file.role === "normal")
        .map((file) => file.name)
        .sort(),
    ).toEqual(["paving", "roof", "rock"].sort());
  });

  it("surfaceUV reports the tile size and aspect of the texture a surface uses", () => {
    expect(surfaceUV("paving")).toEqual({ tileSizeM: TEXTURES.paving.tileSizeM, aspect: 2 });
    expect(surfaceUV("stone")).toEqual(surfaceUV("paving"));
    for (const name of Object.keys(SURFACE_TEXTURE) as SurfaceName[]) {
      expect(surfaceUV(name).tileSizeM).toBeGreaterThan(0);
    }
  });
});
