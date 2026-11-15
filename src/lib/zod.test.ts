import { describe, expect, it } from "vitest";

import { z } from "./zod";

describe("the shared Zod entry point", () => {
  it("turns off code generation, so an enforced CSP sees no `new Function` probe", () => {
    expect(z.config().jitless).toBe(true);
  });

  it("still validates objects with the interpreter", () => {
    const schema = z.object({ name: z.string().min(1) });

    expect(schema.safeParse({ name: "a" }).success).toBe(true);
    expect(schema.safeParse({ name: "" }).success).toBe(false);
  });
});
