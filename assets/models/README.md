# Model kaynakları (sunulmaz)

Bu klasör, `npm run models:bake` komutunun okuduğu **kaynak** GLB dosyalarını tutar. `public/` altında olmadığı için siteyle birlikte yayınlanmaz; yayınlanan dosyalar `public/models/` altındaki pişirilmiş GLB'lerdir (docs/adr/0021).

Her paket klasöründe:

- kullanılan GLB dosyaları (paketin `Models/GLB format` ya da `Models/GLTF format` klasöründen, adları değişmeden),
- paketin palet dokusu `Textures/colormap.png` (Nature Kit ve Furniture Kit'te doku yoktur, renk malzemededir),
- paketin `License.txt` dosyası.

Hepsi Kenney'den (https://kenney.nl) indirildi, lisans **CC0 1.0** (https://creativecommons.org/publicdomain/zero/1.0/), indirme tarihi **2026-11-20**.

| Paket klasörü       | İndirme adresi                                               |
| ------------------- | ------------------------------------------------------------ |
| `castle-kit/`       | https://kenney.nl/assets/castle-kit (Castle Kit)             |
| `coaster-kit/`      | https://kenney.nl/assets/coaster-kit (Coaster Kit)           |
| `fantasy-town-kit/` | https://kenney.nl/assets/fantasy-town-kit (Fantasy Town Kit) |
| `food-kit/`         | https://kenney.nl/assets/food-kit (Food Kit)                 |
| `nature-kit/`       | https://kenney.nl/assets/nature-kit (Nature Kit)             |
| `pirate-kit/`       | https://kenney.nl/assets/pirate-kit (Pirate Kit)             |
| `watercraft-pack/`  | https://kenney.nl/assets/watercraft-pack (Watercraft Pack)   |

## Poly Haven (dokulu modeller, ADR-0022)

`polyhaven/<varlik>/` klasörleri `node scripts/fetch-polyhaven.mjs` ile indirilir (CC0 1.0, https://polyhaven.com, her klasörde `License.txt` ve indirme tarihi). Bunlar kaynak glTF, .bin ve jpg dosyalarıdır; `npm run models:bake` bunları `public/models/polyhaven/` ve `public/models/atlas/` altına pişirir.

## Sketchfab spor salonu aletleri (CC BY 4.0, ADR-0023)

`sketchfab-gym/` klasörü **git'e girmez** (`.gitignore`: `/assets/models/sketchfab-gym/`): 19 GLB toplam yaklaşık 315 MB. Pişmiş çıktılar (`public/models/sketchfab-gym/`) ve `src/content/modelCredits.json` commit edilir; kaynaklara yalnızca modeller yeniden pişirileceği zaman gerekir.

Yeniden indirmek için:

1. `public/models/LICENSES.md` içindeki `sketchfab-gym/` satırlarında model sayfasının bağlantısı ve kaynak dosyanın adı yazılıdır (örneğin `https://sketchfab.com/3d-models/weight-bench-…` ve `weight_bench.glb`).
2. Sketchfab'te (ücretsiz hesapla) her sayfadan **glTF → GLB** biçimini indirin. Dosya adı Sketchfab'in verdiği addır; değiştirmeden bu klasöre koyun.
3. `npm run models:bake` çalıştırın. Bake, dosyanın içindeki yazar ve kaynak bağlantısını (`asset.extras`) LICENSES.md satırıyla karşılaştırır; uyuşmazsa hata verir.

Beklenen dosyalar:

| Dosya                                              | Manifest kimliği                                                                     |
| -------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `45lb_metal_plate.glb`                             | `gym-plate-45`                                                                       |
| `chest_trainer.glb`                                | `gym-pec-deck`                                                                       |
| `gym_equipment.glb`                                | `gym-lat-pulldown`, `gym-pack-shoulder-press`, `gym-pack-bar-rack` (`keepNodes` ile) |
| `incline_bench_press_machine.glb`                  | `gym-incline-press`                                                                  |
| `inspire_-_ft1_functional_trainer.glb`             | `gym-cable-trainer`                                                                  |
| `leg_extension.glb`                                | `gym-leg-extension`                                                                  |
| `leg_press_machine.glb`                            | `gym-leg-press`                                                                      |
| `metal__gymboxing_locker.glb`                      | `gym-locker`                                                                         |
| `muskonge_n24t6n23s5001.glb`                       | `gym-air-bike`                                                                       |
| `power_tower_with_pull-up_bar_and_dip_station.glb` | `gym-power-tower`                                                                    |
| `roman_chair_-_premium_3d_gym_equipment_model.glb` | `gym-roman-chair`                                                                    |
| `seated_leg_curl_trainer.glb`                      | `gym-leg-curl`                                                                       |
| `seated_row_machine.glb`                           | `gym-seated-row`                                                                     |
| `squat_rack.glb`                                   | `gym-squat-rack`                                                                     |
| `training_bench_incline_bench.glb`                 | `gym-adjustable-bench`                                                               |
| `treadmill_machine.glb`                            | `gym-treadmill`                                                                      |
| `water_dispenser.glb`                              | `gym-water-cooler`                                                                   |
| `weight_bench.glb`                                 | `gym-weight-bench`                                                                   |
| `weight_room_set_2.glb`                            | `gym-dumbbell-rack`                                                                  |

`gym_equipment.glb` ve `treadmill_machine.glb` Sketchfab'te "NoAI" etiketlidir; sahibi bilerek kullanmaya karar verdi (LICENSES.md).

Pişmiş modellere göz atmak için: `node scripts/preview-models.mjs --pack sketchfab-gym` (resimler git'e girmeyen `.model-previews/` klasörüne yazılır). Bir kaynağın düğümlerini tek tek görmek için: `node scripts/preview-models.mjs --source assets/models/sketchfab-gym/gym_equipment.glb --nodes`.
