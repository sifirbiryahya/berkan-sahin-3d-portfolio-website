import { describe, expect, it } from "vitest";

import { isIgnorableGlLog } from "../../e2e/glLog";

describe("isIgnorableGlLog", () => {
  it("ignores the software driver's own messages", () => {
    expect(isIgnorableGlLog("GL Driver Message (OpenGL, Performance, GL_CLOSE_PATH_NV)")).toBe(
      true,
    );
  });

  it("ignores the ANGLE HLSL compiler warnings X4122 and X4008", () => {
    expect(
      isIgnorableGlLog("THREE.WebGLProgram: Program Info Log: (1,2): warning X4122: sum of ..."),
    ).toBe(true);
    expect(isIgnorableGlLog("C:\fakepath(120,5-60): warning X4122: sum of ... may differ")).toBe(
      true,
    );
    expect(isIgnorableGlLog("(33,9-40): warning X4008: floating point division by zero")).toBe(
      true,
    );
  });

  it("keeps other HLSL warnings and every real error", () => {
    expect(isIgnorableGlLog("(1,1): warning X3571: pow(f, e) will not work for negative f")).toBe(
      false,
    );
    expect(isIgnorableGlLog("GL_INVALID_OPERATION: glDrawArrays: Mismatch")).toBe(false);
    expect(isIgnorableGlLog("WebGL: INVALID_OPERATION: uniform1i")).toBe(false);
    expect(isIgnorableGlLog("ERROR: 0:12: 'foo' : undeclared identifier")).toBe(false);
    expect(isIgnorableGlLog("ERROR: shader failed (1,1): warning X4122: sum")).toBe(false);
    expect(
      isIgnorableGlLog("THREE.WebGLProgram: Shader Error 0 - (1,2): warning X4122: sum of ..."),
    ).toBe(false);
    expect(isIgnorableGlLog("(1,1): error X3000: syntax error; (2,2): warning X4008: div")).toBe(
      false,
    );
  });
});
