import { SkinnedMesh } from "three";
import { describe, expect, it } from "vitest";

import {
  ANIMAL_JOINT_NAMES,
  ANIMAL_VARIANTS,
  ANIMALS,
  ANIMALS_PER_KIND,
  CAT_BODY,
  DOG_BODY,
} from "@/config/animals";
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
/** A regression alarm for one animal (chamfered boxes are still cheap; stage 15H raised it from 600). */
const MAX_ANIMAL_TRIANGLES = 1200;
/** The plain-box animals had 244 (cat) and 252 (dog) triangles: the detail must show in the count. */
const PLAIN_ANIMAL_TRIANGLES = 260;
/** A nose is "pink" when its red channel leads its green one by more than this (of 255). */
const PINK_RED_MARGIN = 100;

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

describe("the animals' detail (stage 15H)", () => {
  it("every kind has more detail than the plain boxes had, and keeps its joints", () => {
    for (const spec of ANIMALS) {
      const group = createAnimal(spec, mats);
      expect(countStats(group).triangles, spec.id).toBeGreaterThan(PLAIN_ANIMAL_TRIANGLES);
      const names = animalMesh(group)?.skeleton.bones.map((bone) => bone.name);
      expect(names, spec.id).toEqual([...ANIMAL_JOINT_NAMES]);
      disposeAnimal(group, mats);
    }
  });

  it("rounds and tapers the bodies, legs and tails, and gives cats a collar and inner ears", () => {
    for (const body of [CAT_BODY, DOG_BODY]) {
      const rounded = body.parts.filter((part) => part.bevel !== undefined);
      expect(rounded.length).toBeGreaterThanOrEqual(10);
      expect(rounded.some((part) => part.taper !== undefined)).toBe(true);
      expect(rounded.some((part) => part.joint === "tail1")).toBe(true);
      expect(rounded.some((part) => part.joint === "legFL")).toBe(true);
    }
    expect(CAT_BODY.parts.some((part) => part.color === "collar")).toBe(true);
    expect(CAT_BODY.parts.filter((part) => part.cone).length).toBe(2);
  });

  it("uses natural fur colours: no pink noses", () => {
    for (const variants of Object.values(ANIMAL_VARIANTS)) {
      for (const colors of variants) {
        const red = Number.parseInt(colors.nose.slice(1, 3), 16);
        const green = Number.parseInt(colors.nose.slice(3, 5), 16);
        expect(red - green).toBeLessThan(PINK_RED_MARGIN);
      }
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
