import { Group, Mesh, MeshStandardMaterial, ShaderMaterial, type Material } from "three";
import { describe, expect, it, vi } from "vitest";

import { DETAIL_FADE } from "@/config/farDetail";

import { createDetailFader, type CompileInParallel } from "./detailFade";

const HALF_S = DETAIL_FADE.durationS / 2;
const compiled: CompileInParallel = () => Promise.resolve();

/** A group of two meshes that share a material and one with a shader of its own. */
function fixture() {
  const shared = new MeshStandardMaterial({ name: "timber" });
  const pool = new ShaderMaterial();
  const a = new Mesh(undefined, shared);
  const b = new Mesh(undefined, shared);
  const light = new Mesh(undefined, pool);
  const object = new Group().add(a, b, light);
  return { object, a, b, light, shared, pool };
}

const materialOf = (mesh: Mesh): Material => mesh.material as Material;
const settled = () => Promise.resolve();

describe("createDetailFader", () => {
  it("fades out on copies of the shared material and hides the object at the end", async () => {
    const { object, a, b, light, shared, pool } = fixture();
    const fader = createDetailFader(compiled);
    fader.want(object, false);
    expect(fader.wanted(object)).toBe(false);
    await settled();

    expect(fader.step(HALF_S)).toBe(false);
    expect(object.visible).toBe(true);
    expect(materialOf(a)).not.toBe(shared);
    expect(materialOf(a)).toBe(materialOf(b));
    expect(materialOf(a)).toMatchObject({ transparent: true, forceSinglePass: true });
    expect(materialOf(a).opacity).toBeCloseTo(0.5);
    expect(light.material).toBe(pool);
    expect(shared).toMatchObject({ transparent: false, opacity: 1 });

    fader.step(HALF_S);
    expect(object.visible).toBe(false);
    expect([a.material, b.material]).toEqual([shared, shared]);
  });

  it("fades in again and says so once, when the object comes into view", async () => {
    const { object, a, shared } = fixture();
    object.visible = false;
    const fader = createDetailFader(compiled);
    fader.want(object, true);
    expect(object.visible).toBe(false);
    await settled();
    expect(fader.step(HALF_S)).toBe(true);
    expect(object.visible).toBe(true);
    expect(fader.step(HALF_S)).toBe(false);
    expect(a.material).toBe(shared);
    expect(object.visible).toBe(true);
  });

  it("turns round half way without a jump", async () => {
    const { object, a } = fixture();
    const fader = createDetailFader(compiled);
    fader.want(object, false);
    await settled();
    fader.step(HALF_S);
    fader.want(object, true);
    fader.step(HALF_S / 2);
    expect(materialOf(a).opacity).toBeCloseTo(0.75);
  });

  it("leaves the object as it is until the see-through programs are compiled", async () => {
    const { object, a, shared } = fixture();
    let done: () => void = () => undefined;
    const worn: Material[] = [];
    const fader = createDetailFader(() => {
      worn.push(materialOf(a));
      return new Promise((resolve) => {
        done = resolve;
      });
    });
    fader.want(object, false);
    // The compile saw the copy, the screen does not.
    expect(worn[0]).not.toBe(shared);
    fader.step(HALF_S);
    expect(a.material).toBe(shared);
    expect(object.visible).toBe(true);
    done();
    await settled();
    fader.step(HALF_S);
    expect(a.material).not.toBe(shared);
  });

  it("shows and hides at once where nothing compiles in parallel", () => {
    const { object, a, shared } = fixture();
    const fader = createDetailFader(() => null);
    fader.want(object, false);
    expect(fader.step(HALF_S)).toBe(false);
    expect(object.visible).toBe(false);
    fader.want(object, true);
    expect(fader.step(HALF_S)).toBe(true);
    expect(object.visible).toBe(true);
    expect(a.material).toBe(shared);
  });

  it("follows the shared material's colour while it fades (the time of day writes it)", async () => {
    const { object, a, shared } = fixture();
    const fader = createDetailFader(compiled);
    fader.want(object, false);
    await settled();
    shared.color.set("#102030");
    fader.step(HALF_S);
    expect((a.material as unknown as MeshStandardMaterial).color.equals(shared.color)).toBe(true);
  });

  it("puts the shared materials back and frees the copies, not the shared ones", async () => {
    const { object, a, shared } = fixture();
    const fader = createDetailFader(compiled);
    fader.want(object, false);
    await settled();
    fader.step(HALF_S);
    const copyFreed = vi.fn();
    const sharedFreed = vi.fn();
    materialOf(a).addEventListener("dispose", copyFreed);
    shared.addEventListener("dispose", sharedFreed);
    fader.dispose();
    expect(a.material).toBe(shared);
    expect(object.visible).toBe(false);
    expect(copyFreed).toHaveBeenCalledTimes(1);
    expect(sharedFreed).not.toHaveBeenCalled();
  });
});
