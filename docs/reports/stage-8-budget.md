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
