# ADR-0024: Sketchfab fun fair models: one colour-only atlas for models of many materials

- **Status:** Accepted (stage 18A, 2026-12-23). Code: `scripts/lib/glbAtlas.mjs`, `glbSimplify.mjs`, `atlasRun.mjs`, `atlasPack.mjs`, `atlasBake.mjs`, `modelBake.mjs`, `scripts/bake-models.mjs`, `scripts/trace-coaster.mjs`, `src/config/models.ts` + `models.manifest.json`, `src/config/modelAtlas.ts` + `modelAtlas.json`, `src/three/models/atlasMaterial.ts`, `atlasTextures.ts`, `public/models/sketchfab-lunapark/`, `public/models/atlas/fair-color*.webp`. Extends ADR-0022 (atlas) and ADR-0023 (Sketchfab sources, credits).

## Context

The owner downloaded 20 free Sketchfab models for a new fun fair (stage 18, `docs/plans/stage-18-lunapark.md`): 229 MB, CC BY 4.0, most of them with several materials and embedded pictures. Neither bake route fits:

- vertex colours (ADR-0021, 0023) keep one colour per vertex. A fun fair is made of painted signs, stripes, awnings and horse tack: on a simplified mesh they become blotches;
- the Poly Haven atlas (ADR-0022) takes a glTF with one material, one set of three pictures and UVs in 0..1. These files have up to 13 materials, repeat their pictures and mix pictures with plain colours.

Drawing them as they are would cost a draw call per material and per model, far above the budget (120 on `low`, 200 on the desktop tiers).

## Decision

1. **A third route: a GLB row with an `atlas`.** `bakeGlbAtlasModel` keeps only the colour pictures. Each picture becomes one tile of the group's atlas and each plain colour a one-cell swatch (its UVs sit in the middle of the cell), so a model of any number of materials is drawn with **one** material, and all pictured fun fair models with the same one. Rows cut from the same file share its tiles.
   - A repeated picture is used one repeat at a time: each triangle is moved back into 0..1. A triangle wider than one repeat is clamped and counted in the bake's report.
   - The old `KHR_materials_pbrSpecularGlossiness` materials are read too. `recolor`, `remap` (on the picture's pixels, at tile size), `drop` and `keepNodes` work as in ADR-0023; `atlas.tiles` gives a material's picture its own size.
2. **Colour only.** The group `fair` has no normal and no roughness picture (`normal` and `orm` are 0 in `modelAtlas.json`; the URLs are null): one constant roughness (`COLOR_ONLY_SURFACE`). Two pictures more would double or triple the memory for detail nobody sees from the path.
3. **What has no picture stays vertex-coloured** (wheel, coaster track, tent, bears, one booth, the single balloon): those rows join the meshes of `flat` and need no atlas space.
4. **Simplification per tile** (`simplifyTiled`): welded, then meshoptimizer with normals and UVs in the error. A permissive run may join corners across a UV seam, so it runs on one tile's triangles at a time: a triangle never mixes two pictures. The target is shared so that small tiles keep what they have and the big ones split the rest (`tileShares`); sharing by size crushed the few large walls of a booth to spare its hundreds of bulbs.
5. **Skinned meshes are baked in the pose of the file** (both GLB routes): the teddy bears are stored lying in their bind pose.
6. **Quantized atlas files**: byte normals and short UVs, as in ADR-0023.
7. **The coaster's way is measured, not drawn by hand.** `scripts/trace-coaster.mjs` reads the middle rail's tube out of the source and writes 240 evenly spaced points and up vectors to `src/config/lunapark/coasterTrack.json`, in the frame of the baked track. The banking comes from the two running rails.
8. **No brand on a picture.** The tiles are looked at after a bake. The hot dog cart's props carry real drink labels: their picture (`atlas.tiles.props`) is baked at 64 px, where the colours stay and no writing or logo can be read. A row whose licence asks for credit fails the bake when its source file names no author.
9. `node scripts/bake-models.mjs --pack <pack>` bakes one pack for quick looks. It writes no credits and no sizes; a full run closes the work.
10. **`lowDrop`: small parts the low version leaves out** (both GLB routes; materials or nodes). The simplifier shares a phone's few triangles by size, so the tent's 175 bulbs and the coaster's joint balls took most of them: the tent lost its stripes, the fun house its door. The parts are left out before the simplification, after the model is placed, so the low version stands exactly where the full one does.
11. **`atlas.covers`: writing painted into a picture** (stage 19). A row names rectangles of a source picture (0..1) and what covers them: a plain colour or another place of the same picture, so stripes go on. "TICKETS", "THE CLAW" and the ticket booth's logos went this way; the fair's signs are Turkish and written with our own bulbs (`config/lunapark/signs.ts`), so they need no picture and light up at night.
12. **`lowThicken`: posts too thin for a phone** (stage 19). A phone draws without antialiasing, so a post under a pixel wide looks dashed. The low version's named parts are pushed out along their normals; no triangle is added.

## Consequences

- 27 rows from 19 files: 3.5 MB on the desktop tiers and 1.25 MB on `low` at most, plus the colour picture (430 KB, 160 KB on `low`).
- Memory: the colour picture is 2048 px (21 MB with mip maps) on the desktop tiers and 1024 px (5 MB) on `low`. It stays resident like the other districts' pictures, so the room view's texture budget rises from 100 to 122 MB on the desktop tiers; `low` keeps its 60 MB (about 40 used).
- The sources are not in git (`localSources`), so the deterministic bake test covers the tracked packs only; the route itself is tested on hand-made files (`tests/scripts/glbAtlas.test.ts`).
- One file of the 20 is not used: the steampunk bazaar falls apart without the island it stands on.
