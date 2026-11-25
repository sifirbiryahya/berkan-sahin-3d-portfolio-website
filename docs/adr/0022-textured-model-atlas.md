# ADR-0022: Textured CC0 models packed into texture atlases

- **Status:** Accepted (stage 15T, 2026-11-25). Code: `scripts/fetch-polyhaven.mjs`, `scripts/bake-models.mjs`, `scripts/lib/atlasBake.mjs`, `scripts/lib/atlasPack.mjs`, `scripts/lib/atlasRun.mjs`, `src/config/modelAtlas.ts` + `modelAtlas.json`, `src/config/models.ts` + `models.manifest.json`, `src/three/models/atlas*.ts`, `assets/models/polyhaven/`, `public/models/atlas/`. Extends ADR-0021.

## Context

ADR-0021 bakes Kenney's models down to vertex colours and drops their textures. That keeps every model on an existing material, so a model never costs a draw call, but it cannot carry a realistic look: the quality of Poly Haven's CC0 furniture (sofa, table, television) lives in its PBR textures (diffuse, normal, arm = ambient occlusion, roughness, metalness). The owner wants furnished, higher-quality rooms (stage 15G).

Giving every textured model its own material would cost one draw call per model and one texture set per model, and the draw call limits (`low` 120, `medium` and `high` 200, CLAUDE.md) are not negotiable.

## Decision

1. **Atlas per group.** The models of a group (the first group is `room`) have their textures packed into **one atlas set**: a colour atlas (sRGB), a normal atlas and an orm atlas (occlusion red, roughness green, metalness blue, the glTF convention). Every model of the group is drawn with **one `MeshStandardMaterial`**, so a whole room's furniture merges into one mesh and one draw call (`MeshBatch`, as before).
2. **Manifest.** An entry may have `atlas: { group, tile? }` and `lowTriangles`; its pack is `polyhaven`. Atlas entries keep their UVs, have no vertex-colour `material` and no `parts`, `remap`, `recolor` or `tint`. The group's numbers live in `src/config/modelAtlas.json` (read by the script, validated with Zod in `modelAtlas.ts`).
3. **Fetching.** `scripts/fetch-polyhaven.mjs` uses Poly Haven's official API (`api.polyhaven.com/files/<id>`, validated with Zod), downloads the 1k glTF, its .bin and its jpg textures into a new empty directory (the downloads are untrusted data: every path is checked to stay inside the asset folder, the download host is fixed, every md5 is checked against the API), then copies the files the glTF names to `assets/models/polyhaven/<id>/` with a `License.txt` (CC0 1.0, source URL, download date). Poly Haven models are public domain and need no account; the script sends the generic User-Agent `portfolio-asset-fetch`.
4. **Bake** (`npm run models:bake`; the vertex-colour path is unchanged and byte-identical):
   - parse the glTF (JSON, external .bin and images; a path may not leave the model's folder), apply node transforms, scale, yaw, centring and grounding like the vertex-colour path;
   - **every UV must lie in 0..1** (a tiny epsilon is clamped); otherwise the bake fails naming the model (a tiling texture cannot live in an atlas tile). A model with more than one texture set also fails;
   - simplify to `maxTriangles` (and, for the `low` tier, `lowTriangles`) with meshoptimizer, keeping normals and UVs in the error measure, each target from the original geometry;
   - resize each model's pictures to the tile minus the padding, copy the picture's edge pixels into the padding (so mip maps and filtering never read the neighbour tile), composite the tiles in manifest order, remap each model's UVs into its tile;
   - write the GLB with POSITION, NORMAL, TEXCOORD_0 and indices only (no material, no image), as `<id>.glb` and `<id>.low.glb`, and the atlases as WebP: `public/models/atlas/<group>-color.webp`, `-normal.webp`, `-orm.webp`, `-color.low.webp`;
   - the same input gives the same bytes (fixed tile order, fixed resize and WebP options); a model above its cap or without a row in `public/models/LICENSES.md` fails the run.
5. **Runtime** (`src/three/models/`): `GLTFLoader` for the geometry and `TextureLoader` for the pictures (colour sRGB, normal and orm linear, `flipY` off to match glTF UVs, mip maps, the tier's anisotropy). A counted cache (`atlasTextures.ts`, like `modelCache.ts`) loads each group and tier once and frees the textures at the last release. `ModelSet.atlasMaterial(group)` returns the one material (map, normalMap except on `low`, roughness and metalness maps from orm); `geometryOf(id)` of an atlas model returns the real UVs and a white colour, so it still follows the `prepare` rule and merges into a `MeshBatch` of that material. The `low` tier loads `<id>.low.glb` and the low atlas. When a load fails, the model is missing from the set and the builders draw the procedural version (one `console.warn`, as in ADR-0021). The set owns the atlas material: a scene built from it must skip that material when disposing.
6. **Budget.** The draw call limits do not change. Scene triangles and the room's triangles and texture memory become per tier (`budgetTriangles`, `budgetRoomTriangles`, `budgetRoomTextureMegabytes` in `src/config/budget.ts`; `scripts/measure-scene-budget.mjs` mirrors them and a test compares). The room view's texture estimate includes the atlas memory (`estimateAtlasMegabytes`).

## The meshoptimizer dependency (CLAUDE.md rule 8)

`meshoptimizer` (MIT, exact version in `package.json`) is a **devDependency**. Reason: offline mesh simplification, which three.js does not provide in usable form (its `SimplifyModifier` is slow, lossy and ignores UVs). It runs only inside `scripts/lib/atlasBake.mjs`; it is never imported by `src` and never shipped to the browser, so the bundle, the content security policy (no WASM at runtime, ADR-0005) and the cold-load payload do not change. Its simplifier API (`MeshoptSimplifier.simplifyWithAttributes`, `compactMesh`) was checked in the package's typings and README in `node_modules`.

## Sizes per tier

| Tier             | Colour  | Normal  | Orm     | Geometry       |
| ---------------- | ------- | ------- | ------- | -------------- |
| `low` (phones)   | 1024 px | none    | 1024 px | `<id>.low.glb` |
| `medium`, `high` | 2048 px | 1024 px | 1024 px | `<id>.glb`     |

The layout is made once for the largest colour atlas (the reference): 512 px cells, so 4 x 4 = 16 one-cell models, with a 16 px padding. A smaller atlas scales the layout (256 px cells, 8 px padding), so the same UVs fit every size. A model may ask for a bigger tile (`atlas.tile`, a multiple of the cell). Medium and high share the same files. GPU memory (RGBA with mip maps): about 33 MB on medium and high, about 11 MB on low.

## Consequences

- A room's furniture is one mesh and one draw call however many pieces it has; the cost moves to texture memory and triangles, which is why the room budget rises (120k triangles, 100 MB on the desktop tiers).
- Models are tied to their atlas: adding or removing a model of a group re-lays the tiles out and changes every file of the group (the bake rewrites them together; a group with a failed model writes nothing).
- Each model gets a small share of the atlas (480 px of picture on the desktop tiers instead of the source's 1024 px). Close-up quality is traded for the draw call limit; a model that deserves more asks for a bigger tile.
- Models with tiling textures, several materials or `KHR_texture_transform` cannot join an atlas; they are replaced by another piece or keep their own material.
- Texture memory is only paid while an atlas group is loaded (the room view); the square does not load one.

## Addendum: the furnished rooms (stage 15G, 2026-11-25)

- **One group per room** (`room-cv`, `room-about`, `room-posts`, `room-contact`; `src/config/modelAtlas.json`), not one shared group: a group holds 16 cells of 512 px, and the four rooms need about 30 models. A room view holds the pictures of its own room only (`estimateLargestAtlasMegabytes`, about 33 MB on the desktop tiers), and the models of a room load when the character walks to its door (`RoomPrefetcher`, `loadRoomModels`). Big pieces (desk, bookshelf, sofa, lounge chair, shelves) take a 2 x 2 tile; a model used by two rooms is a second manifest row with its own id.
- **Picking.** Only single-material models whose UVs lie in 0..1 can join an atlas; most lamps, clocks and picture frames fail the first test (glass, flame, artwork have their own material) and the Poly Haven models with tiling textures (`ClassicConsole_01`, `Ottoman_01`, `WoodenChair_01`) fail the second. Colours were checked by eye on the downloaded diffuse pictures: dark wood, leather, grey metal, navy, forest green, oxblood. The worn bookshelf's whitewashed wood is darkened to walnut with `tint` (vertex colours of the atlas material, which is white otherwise).
- **Layout data.** `src/config/modelBounds.json` is written by `npm run models:bake` (the size of every atlas model) so the pure layout code (`itemSize`, `isStanding`, `resolvePlacement`) knows a footprint without loading the model; a test compares it with the real bounds. A `model` item has a `role`: when its model did not load, `fallbackItem` draws the procedural piece with the same job (desk, armchair, bookcase, chest, lantern, or nothing).
- **Material.** `side: DoubleSide` on the atlas material (a few percent of the simplified triangles wind against their normals) and `vertexColors` (for `tint`). The room's own image-based light (`SceneEnvironment` "room" mode) lights the furniture; the offline pictures give the furniture the same light (`ROOM_RENDER.furnitureEnvironment`).
- **Lifetime.** A room build holds the model set it was built with and frees it with the build; the atlas mesh (`atlas:<group>`) is skipped when the build disposes its geometry because the material belongs to the set.

## Addendum: the iron gym (stage 15E', 2026-11-25)

The gym is drawn by code (no suitable CC0 gym models exist), so it needs no atlas and no new texture or dependency. What it adds to the material system:

- **`metal`** (`MeshStandardMaterial`, metalness 0.9, roughness 0.32, vertex colours; `METAL` in `config/builders.ts`): chrome bars, handles, pulleys, cables, J-hooks and bolts merge into one mesh (`gym:metal`). The environment light gives the shine, so no new light is needed.
- **`mirror`** (metalness 0.15, roughness 0.7; `MIRROR`; the glass tone is a warm grey `#7d786c`: a polished metal reflected the bright sky so strongly that it read as a blue sign by day): one quad in a steel frame (`gym:mirror`). It is a cheap reflection of the scene's environment, not a render pass. The panel leans back by 12 degrees, otherwise the low arrival camera would see the dark ground in it instead of the sky.
- **Rubber** (floor tiles, plates, grips, dumbbell heads, tyre) and matte black steel stay on `flat` (roughness 0.9): no third material was needed. The barbell, a mesh of its own on `gym:barbell`, now has two meshes (the plates on `flat`, the bar on `metal`).
- **Draw calls.** The gym grew from 5 to 8 meshes (flat, timber, metal, mirror, foliage, glass, and the barbell's two); the gym view stays well under the 200 call limit (120 on `low`). Triangles: about 28k on the desktop tiers (district budget 30k), about 12k on `low` (`GYM_LOW_TRIANGLES`, 16k).
- **Detail per tier.** `gymDetail(foliageScale)` (`config/gym/detail.ts`): the full detail from foliage scale 1 (medium, high), a reduced one on `low` (fewer sides, no bolts, hole rows, knurl bands, lugs or chain links; floor tiles of 2 m instead of 1 m). The same objects and draw calls on both.
- **Parts kit.** `src/three/builders/gym/kit.ts`: boxes, bevelled slabs and solids of revolution with a hard-edged profile (plates, hex dumbbell heads, kettlebells, the tyre), smooth shading round the axis.

## Addendum: the garden and the park (stage 15E', 2026-11-26)

- **Two small groups for the districts** (`garden`, `park`; `src/config/modelAtlas.json`, `DISTRICT_ATLAS_GROUPS` in `src/config/models.ts`). Unlike a room's models, the districts' load with the world (`DISTRICT_MODEL_IDS`, `WORLD_MODEL_IDS`) and their pictures stay in memory while a room is shown, so the groups are small: `garden` is 1024 px colour, 512 px normal and orm (8.4 MB; low: 512 px colour, no normal), `park` is 512 px colour, 256 px orm and no normal map (1.8 MB). `estimateRoomTextureMegabytes` adds both (a test keeps the room view under its 100 MB / 60 MB budget, 97 MB on the desktop tiers).
- **One mesh each** (`garden:atlas`, `park:atlas`), drawn with the group's material, which belongs to the model set: `Districts.tsx` skips it when it frees a district's meshes. A model that did not load is replaced by a stand-in of the same size (stone ring, box, bin, crate), so every navigation obstacle always blocks something that is drawn.
- **Models** (all CC0, Poly Haven, `public/models/LICENSES.md`): the garden's stone fire pit, a painted bench, two planter boxes and the tool corner (spade, pickaxe, watering can, hose, trowel, bucket from `the_shed` and its neighbours); the park's bench, two crates, a navy drum (the bins) and a utility cabinet. Rejected because they have more than one texture set (the atlas needs one): the picnic table (code), the street lamps and the litter bin (code). The bench is 1.04 m long: `benchModelStretchX` stretches it along its length to the 1.8 m of the square's bench, so a bench of either kind has the same obstacle and seat.
- **Triangle caps are small** (350 to 1500 per model, 260 to 800 on `low`): the garden has its own 45 000 triangle budget, and its beds' petals and leaves (80 percent of it) were planted 35 percent more loosely (`BED_STYLE.densityScale`) to make room for the models.
- The Quaternius Stylized Nature MegaKit could not be fetched without a login (its download is a purchase page on itch.io), so the conifers are the baked Nature Kit pines and cypresses.
