/**
 * Render budgets of the 3D scene. Unit tests check the generated geometry against them, and the
 * dev stats overlay warns when the live renderer exceeds them. Plain data.
 */
export const BUDGET = {
  /** Draw calls for the main pass of the whole scene (the shadow pass adds roughly a quarter). */
  drawCalls: 120,
  /** Triangles in the whole scene. */
  triangles: 100_000,
  /** GPU memory for textures, including mip maps, in megabytes. */
  textureMegabytes: 24,
  /** Dynamic lights in the scene. */
  lights: 2,
  /** One house, merged: triangles, meshes (= draw calls) and materials. */
  house: { triangles: 3000, meshes: 6, materials: 6 },
  /** Largest total size of the files in public/textures, in kilobytes. */
  textureFilesKilobytes: 1500,
} as const;
