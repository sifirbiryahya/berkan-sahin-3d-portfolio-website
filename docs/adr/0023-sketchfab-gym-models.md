# ADR-0023: Sketchfab CC BY gym models: vertex-colour bake with simplification, box parts and credits

- **Status:** Accepted (stage 16A/16B, 2026-12-03). Code: `scripts/bake-models.mjs`, `scripts/lib/modelBake.mjs`, `scripts/lib/modelSimplify.mjs`, `scripts/lib/manifestSchema.mjs`, `scripts/preview-models.mjs`, `src/config/models.ts` + `models.manifest.json`, `src/three/models/` (`modelSet.ts`, `modelCache.ts`), `src/three/geometry/attributes.ts` (`floatAttributes`), `src/content/modelCredits.ts` + `modelCredits.json`, `src/app/(interior)/kaynaklar/`, `public/models/sketchfab-gym/`, `public/models/LICENSES.md`. Extends ADR-0021; ADR-0022's atlas path is not used.

## Context

The owner wants a real gym (stage 16, `docs/plans/stage-16-gym.md`) and downloaded 19 free Sketchfab models into `assets/models/sketchfab-gym/`. They differ from every model the bake has taken so far:

- **Licence.** All are CC BY 4.0, not CC0: the site must credit title, author, source and licence, and say the models were changed. The credits are in each file's `asset.extras`. Two (`gym_equipment.glb`, `treadmill_machine.glb`) carry Sketchfab's "NoAI" tag; the owner chose to use them (they are shown, never used to train anything).
- **Size.** About 3 million triangles and 315 MB together (up to 1.44 million triangles for the squat rack). The gym's budget is tens of thousands of triangles; the files cannot go into git.
- **Format.** Textures embedded in the GLB (`bufferView` images), many materials per model, UVs far outside 0..1, `KHR_texture_transform`, lines next to triangles, blended and transmissive materials, a showroom floor and walls in one file, twelve machines in another, centimetres in some and metres in others.

The atlas path (ADR-0022) needs one material and UVs in 0..1; 7 of the 19 qualify. The vertex-colour path (ADR-0021) costs no draw call and no texture memory, and loses only fine texture detail (leather grain, brushed metal), which a simplified machine at gym distance would not show anyway; it also removes the brand logos.

## Decision

1. **Vertex-colour bake, extended** (`modelBake.mjs`; the old models bake byte-identically, checked by re-baking):
   - embedded pictures are decoded with `sharp` from their bytes, at most 256 px (a cheap low-pass: one colour per vertex should be the area's colour, not a fibre's); external pictures stay full size;
   - texture coordinates wrap by the sampler (repeat, clamp, mirror) and go through `KHR_texture_transform`; `COLOR_0` multiplies the base colour, as glTF says;
   - lines and points are skipped and counted, not refused (the atlas path still refuses them);
   - `recolor` of a textured material replaces its texture with one flat colour; a remap may use `mode: "shade"` (the target colour times the texel's luminance), because the per-channel ratio of a saturated source colour (pure red, ochre) blows noise in its empty channel up into another hue.
2. **Where a triangle goes** (first rule wins): `drop` (materials, nodes, pieces, boxes) throws it away; a part's `pieces` (see the addendum on moving machines); a part's `nodes`; a part's `materials`; a part's `box` (centroid inside, in the coordinates of the baked file: the centring and grounding are measured before any box applies and not again afterwards); a part's palette `colors`; with `autoGlass`, the `glass` part when the material is transmissive or blended with an alpha under 0.9 (a blended triangle under 0.02 draws nothing and is dropped); the body. `keepNodes` bakes one subtree, so one file gives several manifest rows (`gym_equipment.glb` gives the lat pulldown and two spare machines). Names in `drop` and `keepNodes` that the file lacks are errors.
3. **Simplification** (`modelSimplify.mjs`, meshoptimizer, already a dev dependency: ADR-0022). A model above `maxTriangles` is baked again keeping even sub-millimetre triangles (cutting them leaves cracks), then each part is welded (same position, normal and colour to 1/1000: the source's UV seams split vertices the baked file does not need to split) and simplified with `simplifyWithAttributes` (normals weight 0.5, colours 1, error limit 1, no `LockBorder`) to its share of the cap, in proportion to its triangle count (at least 12). For every part the plain, `Permissive` and `Permissive` + `Prune` runs are tried and the one with the smallest error that reaches the target wins: a plain run held back by colour seams reaches the target by collapsing whole shapes (a bench lost its legs). `Prune` alone, as in the atlas path, emptied models made of many shells (a plate, the cable trainer), so a pruned run must keep a quarter of its target. The sloppy simplifier is the last resort. If the total stays above the cap, the shares shrink and the run repeats; the cap check still fails the bake above it. `lowTriangles` now also works for vertex-colour models: `<id>.low.glb`, simplified from the original, loaded on the `low` tier (`modelUrl`, and `modelCache` keys such loads by tier).
4. **Quantized files** (`quantize`): NORMAL as normalised signed bytes and COLOR_0 as normalised unsigned bytes, three bytes and a pad per vertex (`byteStride` 4, glTF's alignment rule), with `KHR_mesh_quantization` required (three's `GLTFLoader` supports it). The files are about half the size. `floatAttributes` (in `prepare` and `modelFromScene`) turns them back into plain float attributes, so they merge into the existing material meshes like any other model. The colours are linear 8-bit: dark tones step by about 1.5 sRGB levels, invisible on a machine.
5. **Local sources.** `/assets/models/sketchfab-gym/` is git-ignored; the baked files are committed. A pack with `localSources: true` is checked for its baked files and its LICENSES.md rows instead of its sources (`models.test.ts`). `assets/models/README.md` says how to download them again from the links in LICENSES.md.
6. **Credits.** Every source with `asset.extras` must have a LICENSES.md row containing its author and source link, or the bake fails. The bake writes `src/content/modelCredits.json` (title, author, profile, source, licence, ids), validated with Zod in `modelCredits.ts`; a test compares it with LICENSES.md and the manifest. The Turkish page `/kaynaklar` ("3D model kaynakları"), linked from the settings panel, lists every model with its title and author links (new tab, `rel="noopener noreferrer"`), the licence's name and the note "değiştirildi"; the licence itself is linked once, in the introduction, because every row has the same one (stage 17C). LICENSES.md rows of CC BY models carry "CC BY 4.0", the licence link, the author, the `sketchfab.com/3d-models/` page and "değiştirildi" (a test checks).
7. **Byte targets per pack** (`MODEL_BYTES_TARGET`, `src/config/models.ts`): the Kenney packs keep 1.5 MB together; `sketchfab-gym` may use 3 MB for its desktop files and 1.2 MB for its `.low.glb` files.
8. **Preview tool** (`scripts/preview-models.mjs`, development only): renders baked models (and their low variant) or every node of a raw source from three angles in Playwright's Chromium, to choose recolours and check simplification by eye; pictures go to the git-ignored `.model-previews/`.

## Consequences

- The 21 gym models (19 files) take about 1.7 MB on the desktop tiers and 0.75 MB on `low`; each machine is 300 to 6000 triangles (120 to 2400 on `low`) and joins the gym's existing `flat`, `metal` and `glass` meshes: no new draw call per machine. Moving pieces (pads, arms) that are one mesh in the source can be cut out with a box part when stage 16D needs them.
- Fine texture detail and the brand logos are gone; colours follow the owner's palette by manifest `recolor`/`remap` rows, which need care for every new model (the preview tool shows the result).
- Re-baking needs the 315 MB of sources from Sketchfab; without them the gym rows fail and nothing is overwritten.
- A new CC BY model needs a manifest row, a LICENSES.md row with its author and link, and a re-bake (which updates the credits page).

## Ek: dambıl rafı (2026-12-22)

`weight_room_set_2` kaynağında dambıllar rafın üstünde değil, yerde duruyor. Bake sırasında atılırlar (`drop.boxes`); yalnız rafın iskeleti kalır. Her rafın üç tablasına 18 altıgen dambıl kodla dizilir (`GYM_MACHINE_DETAIL.dumbbellRack`). Salon zemini açık gridir, çünkü siyah ve lacivert makineler platformun koyu kauçuğunda seçilmiyordu.

## Ek: makinelerin hareketli parçaları (2026-12-22)

Pec deck, oturarak çekiş, leg press, bacak uzatma, bacak bükme ve bisiklet ilk halinde sabitti: kutu parçaları eğik ya da iç içe duran kolları temiz kesemiyordu.

- **`pieces` kuralı.** Bir parça (ya da `drop`) bağlı bileşenleri ortalarının koordinatıyla sayar: `"pieces": [[x, y, z], …]`, pişmiş dosyanın koordinatlarında, 4 mm toleransla. Bileşen, köşeleri 0,5 mm içinde birleşen üçgenlerin tamamıdır; ağ ve malzeme sınırı aşılır. Üçgen kesilmez, kol bütün olarak ayrılır.
- Adı geçen yerde bileşen yoksa ya da aynı bileşeni iki yer istiyorsa bake hata verir.
- Her hareketli parça bir çizim çağrısıdır: yedi parça ve lat pulldown'ın kablosu ile gym 21'den 29'a çıktı (sınır 30).
