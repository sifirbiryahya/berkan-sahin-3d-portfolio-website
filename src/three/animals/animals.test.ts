import { SkinnedMesh } from "three";
import { describe, expect, it } from "vitest";

import { ANIMAL_JOINT_NAMES, ANIMALS, ANIMALS_PER_KIND } from "@/config/animals";
import { budgetTriangles } from "@/config/budget";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";

import {
  animalMesh,
  animalName,
  createAnimal,
  disposeAnimal,
} from "../builders/animals/createAnimal";
import { countStats } from "../builders/stats";
import { animalsForTier } from "./Animals";
import { createPose, easePose, targetPose } from "./animalPose";

const mats = createFlatMaterialSet();
/** A regression alarm for one animal (boxes are cheap). */
const MAX_ANIMAL_TRIANGLES = 600;

describe("createAnimal", () => {
  it.each(ANIMALS.map((spec) => [spec.id, spec] as const))(
    "%s is one skinned mesh with a bone per joint, small and named",
    (_, spec) => {
      const group = createAnimal(spec, mats);
      const mesh = animalMesh(group);
      expect(mesh).toBeInstanceOf(SkinnedMesh);
      expect(mesh?.name).toBe(animalName(spec.id));
      if (mesh === null) return;
      expect(mesh.skeleton.bones.map((bone) => bone.name)).toEqual([...ANIMAL_JOINT_NAMES]);
      const stats = countStats(group);
      expect(stats.meshes).toBe(1);
      expect(stats.triangles).toBeLessThanOrEqual(MAX_ANIMAL_TRIANGLES);
      disposeAnimal(group, mats);
    },
  );

  it("every animal stands on the ground (its lowest vertex is at y = 0)", () => {
    for (const spec of ANIMALS) {
      const group = createAnimal(spec, mats);
      const mesh = animalMesh(group);
      if (mesh === null) throw new Error("no mesh");
      mesh.geometry.computeBoundingBox();
      expect(mesh.geometry.boundingBox?.min.y).toBeCloseTo(0, 3);
      disposeAnimal(group, mats);
    }
  });
});

describe("animalsForTier", () => {
  it("shows fewer animals on the low tier and all of them otherwise", () => {
    expect(animalsForTier("high")).toHaveLength(ANIMALS.length);
    const low = animalsForTier("low");
    expect(low.filter((spec) => spec.kind === "cat")).toHaveLength(ANIMALS_PER_KIND.low.cat);
    expect(low.filter((spec) => spec.kind === "dog")).toHaveLength(ANIMALS_PER_KIND.low.dog);
  });

  it("all of them together stay a small share of the render budget", () => {
    const triangles = ANIMALS.reduce((sum, spec) => {
      const group = createAnimal(spec, mats);
      const count = countStats(group).triangles;
      disposeAnimal(group, mats);
      return sum + count;
    }, 0);
    expect(triangles).toBeLessThan(budgetTriangles("low") / 20);
  });
});

describe("animal poses", () => {
  const input = {
    kind: "cat" as const,
    speed: 0,
    walked: 0,
    time: 0,
    wagging: false,
  };

  it("sitting and lying lower the body; lying lowers it more", () => {
    const sit = targetPose({ ...input, activity: "sit" }, createPose());
    const lie = targetPose({ ...input, activity: "lie" }, createPose());
    expect(sit.lift).toBeLessThan(0);
    expect(lie.lift).toBeLessThan(sit.lift);
  });

  it("walking swings diagonal legs together and opposite pairs apart", () => {
    const walk = targetPose(
      { ...input, kind: "dog", activity: "walk", speed: 1, walked: 0.12 },
      createPose(),
    );
    expect(walk.joints.legFL.x).toBeCloseTo(walk.joints.legBR.x);
    expect(walk.joints.legFR.x).toBeCloseTo(walk.joints.legBL.x);
    expect(Math.sign(walk.joints.legFL.x)).toBe(-Math.sign(walk.joints.legFR.x));
  });

  it("eases towards the target, and jumps at an infinite rate", () => {
    const target = targetPose({ ...input, activity: "lie" }, createPose());
    const shown = createPose();
    easePose(shown, target, 6, 1 / 30);
    expect(shown.lift).toBeLessThan(0);
    expect(shown.lift).toBeGreaterThan(target.lift);
    easePose(shown, target, Infinity, 1 / 30);
    expect(shown.lift).toBe(target.lift);
  });
});
