# Aşama 8 bütçe raporu

Bu rapor Aşama 8'in (8A + 8B) ölçümlerini toplar. Aşağıdaki bölümler kronolojiktir (başlangıç → adım adım → 8B sonu); tabloları `node scripts/measure-scene-budget.mjs` üretir. Gerçek GPU (GTX 1650 SUPER, `--headed`) dışındaki koşular yazılım çizicisiyle (SwiftShader) yapılmıştır; onlarda fps ve TBT karşılaştırılamaz.

## Özet (8B sonu, gerçek GPU, 3 soğuk yüklemenin medyanı)

| ölçüt                                       | Aşama 8 öncesi | 8B sonu (medium) | 8B sonu (high) | bütçe / hedef                        |
| ------------------------------------------- | -------------- | ---------------- | -------------- | ------------------------------------ |
| ilk 3D yükü (sahne chunk + doku, aktarılan) | 809 KB         | 850 KB           | 876 KB         | ≤ 10 MB (yaklaşık %8,5)              |
| sayfa kabuğu (HTML, CSS, ortak JS)          | —              | 492 KB           | 492 KB         | —                                    |
| çizim çağrısı                               | 62             | 78               | 89             | ≤ 120                                |
| üçgen                                       | 17,4k          | 78,7k            | 79,6k          | ≤ 100k                               |
| doku sayısı                                 | 11             | 12               | 23             | —                                    |
| sahne hazır olma süresi                     | 1701 ms        | 1582 ms          | 1668 ms        | —                                    |
| TBT (hazır olana dek)                       | 165 ms         | 96 ms            | 198 ms         | —                                    |
| en uzun görev                               | 149 ms         | 100 ms           | 143 ms         | —                                    |
| fps (5 sn)                                  | 142            | 144              | 144            | ~60 hedef (ekran 144 Hz ile sınırlı) |

Notlar: high katmanda TBT, ilk karede bloom/vinyet derlemesi yüzünden medium'dan yüksektir; ilk 3D yükü iki katmanda da hedefin onda birinden azdır. Tembel post-processing chunk'ı yalnız high katmanda istenir (+25 KB).

### İç mekân sayfaları (8B)

- Arka planlar `public/images/interiors/*.webp`, 2400×1350, kaynak dosya başına yaklaşık 245–275 KB. `next/image` ile tarayıcıya masaüstünde 1920 w varyantı olarak 55–70 KB, 390 px ekranda (DPR 3) 1200 w varyantı olarak 33–43 KB aktarılır.
- Dört iç sayfada da three chunk'ı yüklenmez (`check:three-chunks`, `three-isolation` e2e ve tarayıcı ölçümü: 0 chunk).
- Yazılım çizicisinde (SwiftShader) üretim derlemesinde ölçülen LCP: masaüstü 520–816 ms, mobil 296–340 ms; CLS 0,000 (a11y-perf denetimi). Gerçek cihaz ölçümü Aşama 10'a kalır.

## 3D budget: before stage 8 (baseline) (median of 3 cold loads)

Renderer: ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)

| metric                          | value                        |
| ------------------------------- | ---------------------------- |
| scene chunk (transferred)       | 262 KB                       |
| textures (transferred)          | 548 KB                       |
| initial 3D payload              | 809 KB (target <= 10 MB: ok) |
| time to scene ready             | 5114 ms                      |
| total blocking time until ready | 3716 ms                      |
| longest long task               | 1223 ms                      |
| fps (5 s, rAF)                  | 3.3                          |
| draw calls                      | 0                            |
| triangles                       | 0                            |
| geometries / textures           | 0 / 0                        |
| world build / shader compile    | 0 ms / 0 ms                  |

## 3D budget: before stage 8 (baseline, headed GPU) (median of 3 cold loads)

Renderer: ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 SUPER (0x00002187) Direct3D11 vs_5_0 ps_5_0, D3D11)

| metric                          | value                        |
| ------------------------------- | ---------------------------- |
| scene chunk (transferred)       | 262 KB                       |
| textures (transferred)          | 548 KB                       |
| initial 3D payload              | 809 KB (target <= 10 MB: ok) |
| time to scene ready             | 1701 ms                      |
| total blocking time until ready | 165 ms                       |
| longest long task               | 149 ms                       |
| fps (5 s, rAF)                  | 142.4                        |
| draw calls                      | 62                           |
| triangles                       | 17404                        |
| geometries / textures           | 62 / 11                      |
| world build / shader compile    | 0 ms / 0 ms                  |

## 3D budget: after step 2 (staged build + compileAsync + held first render) (median of 3 cold loads)

Renderer: ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 SUPER (0x00002187) Direct3D11 vs_5_0 ps_5_0, D3D11)

| metric                          | value                        |
| ------------------------------- | ---------------------------- |
| scene chunk (transferred)       | 263 KB                       |
| textures (transferred)          | 548 KB                       |
| initial 3D payload              | 810 KB (target <= 10 MB: ok) |
| time to scene ready             | 1548 ms                      |
| total blocking time until ready | 60 ms                        |
| longest long task               | 83 ms                        |
| fps (5 s, rAF)                  | 144.1                        |
| draw calls                      | 58                           |
| triangles                       | 17255                        |
| geometries / textures           | 59 / 11                      |
| world build / shader compile    | 67 ms / 216 ms               |

## 3D budget: after steps 3-5 (atmosphere) (median of 3 cold loads)

Renderer: ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 SUPER (0x00002187) Direct3D11 vs_5_0 ps_5_0, D3D11)

| metric                          | value                        |
| ------------------------------- | ---------------------------- |
| scene chunk (transferred)       | 268 KB                       |
| textures (transferred)          | 548 KB                       |
| initial 3D payload              | 815 KB (target <= 10 MB: ok) |
| time to scene ready             | 1620 ms                      |
| total blocking time until ready | 122 ms                       |
| longest long task               | 121 ms                       |
| fps (5 s, rAF)                  | 144.1                        |
| draw calls                      | 59                           |
| triangles                       | 26997                        |
| geometries / textures           | 60 / 11                      |
| world build / shader compile    | 135 ms / 242 ms              |

## 3D budget: after steps 6-7 (vegetation, ships, castle) (median of 5 cold loads)

Renderer: ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 SUPER (0x00002187) Direct3D11 vs_5_0 ps_5_0, D3D11)

| metric                          | value                        |
| ------------------------------- | ---------------------------- |
| scene chunk (transferred)       | 278 KB                       |
| textures (transferred)          | 548 KB                       |
| initial 3D payload              | 825 KB (target <= 10 MB: ok) |
| time to scene ready             | 1486 ms                      |
| total blocking time until ready | 57 ms                        |
| longest long task               | 85 ms                        |
| fps (5 s, rAF)                  | 144.1                        |
| draw calls                      | 78                           |
| triangles                       | 71356                        |
| geometries / textures           | 80 / 11                      |
| world build / shader compile    | 162 ms / 260 ms              |

## 3D budget: after step 8-9 (character, door closing) (median of 5 cold loads)

Renderer: ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 SUPER (0x00002187) Direct3D11 vs_5_0 ps_5_0, D3D11)

| metric                          | value                        |
| ------------------------------- | ---------------------------- |
| scene chunk (transferred)       | 282 KB                       |
| textures (transferred)          | 548 KB                       |
| initial 3D payload              | 829 KB (target <= 10 MB: ok) |
| time to scene ready             | 1501 ms                      |
| total blocking time until ready | 59 ms                        |
| longest long task               | 84 ms                        |
| fps (5 s, rAF)                  | 144.2                        |
| draw calls                      | 77                           |
| triangles                       | 71760                        |
| geometries / textures           | 79 / 12                      |
| world build / shader compile    | 162 ms / 257 ms              |

## 3D budget: step 10: medium tier (post-processing off) (median of 5 cold loads, ?quality=medium)

Renderer: ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 SUPER (0x00002187) Direct3D11 vs_5_0 ps_5_0, D3D11)

| metric                                         | value                        |
| ---------------------------------------------- | ---------------------------- |
| scene chunks (transferred)                     | 299 KB                       |
| post-processing chunk (transferred)            | 0 KB                         |
| textures (transferred)                         | 548 KB                       |
| page shell: HTML, CSS, shared JS (transferred) | 492 KB                       |
| tier / post-processing at the end              | medium / false               |
| initial 3D payload                             | 846 KB (target <= 10 MB: ok) |
| time to scene ready                            | 1745 ms                      |
| total blocking time until ready                | 67 ms                        |
| longest long task                              | 90 ms                        |
| fps (5 s, rAF)                                 | 144.1                        |
| draw calls                                     | 77                           |
| triangles                                      | 71760                        |
| geometries / textures                          | 79 / 12                      |
| world build / shader compile                   | 190 ms / 308 ms              |

## 3D budget: step 10: high tier (bloom + vignette, MSAA 2) (median of 5 cold loads, ?quality=high)

Renderer: ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 SUPER (0x00002187) Direct3D11 vs_5_0 ps_5_0, D3D11)

| metric                                         | value                        |
| ---------------------------------------------- | ---------------------------- |
| scene chunks (transferred)                     | 299 KB                       |
| post-processing chunk (transferred)            | 25 KB                        |
| textures (transferred)                         | 548 KB                       |
| page shell: HTML, CSS, shared JS (transferred) | 492 KB                       |
| tier / post-processing at the end              | high / true                  |
| initial 3D payload                             | 872 KB (target <= 10 MB: ok) |
| time to scene ready                            | 1513 ms                      |
| total blocking time until ready                | 140 ms                       |
| longest long task                              | 126 ms                       |
| fps (5 s, rAF)                                 | 144.1                        |
| draw calls                                     | 89                           |
| triangles                                      | 72731                        |
| geometries / textures                          | 81 / 23                      |
| world build / shader compile                   | 165 ms / 273 ms              |

## Step 10: what the post-processing costs (GTX 1650 SUPER, headed, frame limiter off)

`rAF` frame rate with the limiter off is only a GPU-cost signal when the GPU is the bottleneck, so the
canvas was enlarged until it is (1920x1080 at device pixel ratio 1.5 = 4.67 Mpx, the `high` DPR cap).
Median fps of one 5 s sample after "ready" + 3 s; frame time = 1000 / fps.

| canvas                                  | medium          | high, `fx=off`  | high (bloom + vignette, MSAA 2) | cost of post-processing |
| --------------------------------------- | --------------- | --------------- | ------------------------------- | ----------------------- |
| 1920x1080 @ 1.5 (4.67 Mpx), limiter off | 453 fps, 2.2 ms | 409 fps, 2.4 ms | 261 fps, 3.8 ms                 | +1.4 ms                 |
| 1440x900 @ 1 (1.30 Mpx), limiter off    | 892 fps, 1.1 ms | n/a             | 866 fps, 1.2 ms                 | +0.03 ms (CPU-bound)    |
| 1440x900 @ 1, display-limited (144 Hz)  | 144.1 fps       | n/a             | 144.1 fps                       | not visible             |

`high` stays far above 60 fps on this GPU in every case. The 5-run tables above show the cold-load
side: post-processing chunk 25 KB transferred (lazy, requested only on `high`), shader compile and
world build unchanged, total blocking time until ready 67 ms (medium) vs 140 ms (high; it includes
the first composer frame and the 1536 shadow map, the chunk itself loads in parallel with the scene).
Draw calls 77 -> 89 (the composer's passes; the counters are accumulated over the whole frame),
triangles +0.9k (the extra clouds), under the budget of 120 / 100k.

"Scene chunks" in these two tables are every JavaScript file that `/` fetches and `/cv` does not
(the script now measures that instead of the three.js chunk alone, because the bundler splits the
scene into several chunks once the post-processing chunk shares three with it): 299 KB. Earlier
tables measured the single three.js chunk (282 KB at the end of steps 8-9), so the +17 KB is mostly
the changed definition (the `/` route's own chunk), not new code.

Render-target memory of the composer (estimate, `estimatePostFxMegabytes`): 1440x900 @ 1 about 48 MB;
1440x900 @ 1.5 about 109 MB; 1920x1080 @ 1.5 about 174 MB (half-float colour + depth, MSAA 2 copies,
bloom chain). Released when the tier drops or the visitor opts out.

## 3D budget: end of stage 8B (medium, headed GPU) (median of 3 cold loads, ?quality=medium)

Renderer: ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 SUPER (0x00002187) Direct3D11 vs_5_0 ps_5_0, D3D11)

| metric                                         | value                        |
| ---------------------------------------------- | ---------------------------- |
| scene chunks (transferred)                     | 303 KB                       |
| post-processing chunk (transferred)            | 0 KB                         |
| textures (transferred)                         | 548 KB                       |
| page shell: HTML, CSS, shared JS (transferred) | 492 KB                       |
| tier / post-processing at the end              | medium / false               |
| initial 3D payload                             | 850 KB (target <= 10 MB: ok) |
| time to scene ready                            | 1582 ms                      |
| total blocking time until ready                | 96 ms                        |
| longest long task                              | 100 ms                       |
| fps (5 s, rAF)                                 | 144.2                        |
| draw calls                                     | 78                           |
| triangles                                      | 78745                        |
| geometries / textures                          | 80 / 12                      |
| world build / shader compile                   | 208 ms / 315 ms              |

## 3D budget: end of stage 8B (high, headed GPU) (median of 3 cold loads, ?quality=high)

Renderer: ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 SUPER (0x00002187) Direct3D11 vs_5_0 ps_5_0, D3D11)

| metric                                         | value                        |
| ---------------------------------------------- | ---------------------------- |
| scene chunks (transferred)                     | 303 KB                       |
| post-processing chunk (transferred)            | 25 KB                        |
| textures (transferred)                         | 548 KB                       |
| page shell: HTML, CSS, shared JS (transferred) | 492 KB                       |
| tier / post-processing at the end              | high / true                  |
| initial 3D payload                             | 876 KB (target <= 10 MB: ok) |
| time to scene ready                            | 1668 ms                      |
| total blocking time until ready                | 198 ms                       |
| longest long task                              | 143 ms                       |
| fps (5 s, rAF)                                 | 144.1                        |
| draw calls                                     | 89                           |
| triangles                                      | 79636                        |
| geometries / textures                          | 81 / 23                      |
| world build / shader compile                   | 275 ms / 330 ms              |
