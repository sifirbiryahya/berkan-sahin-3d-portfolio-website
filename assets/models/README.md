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

## Sketchfab lunapark modelleri (CC BY 4.0, ADR-0024)

`sketchfab-lunapark/` klasörü de **git'e girmez**: 20 GLB, toplam yaklaşık 229 MB. İndirme yolu spor salonununkiyle aynıdır: `public/models/LICENSES.md` içindeki `sketchfab-lunapark/` satırlarında model sayfasının bağlantısı ve kaynak dosyanın adı yazılıdır.

Bir dosyanın adı elle değişti: iki model de `ticket_booth.glb` adıyla iner, ikincisi (çizgili olan) `ticket_booth_striped.glb` diye kaydedilir. İndirilenlerden steampunk pazar (bazaar) kullanılmadı: adası olmadan parçaları havada kalıyor.

| Dosya                                             | Manifest kimliği                                                                    |
| ------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `3d_cartoon_balloons.glb`                         | `fair-balloon-bunch`                                                                |
| `abandonded_roller_coaster_cart.glb`              | `fair-coaster-cart`                                                                 |
| `air_balloons.glb`                                | `fair-balloon`                                                                      |
| `basketball_arcade_.blend_free_low_poly_v1.0.glb` | `fair-basketball`                                                                   |
| `bumper_car_unity3d.glb`                          | `fair-bumper-car`                                                                   |
| `circus_tent.glb`                                 | `fair-tent`                                                                         |
| `claw_machine.glb`                                | `fair-claw`                                                                         |
| `coffee_cart.glb`                                 | `fair-cart-coffee`                                                                  |
| `ferris_wheel.glb`                                | `fair-wheel-frame`, `fair-wheel-cabin`, `fair-wheel-stand`                          |
| `fun_house.glb`                                   | `fair-funhouse`                                                                     |
| `new_york_hot_dog_cart.glb`                       | `fair-cart-hotdog`                                                                  |
| `pirate_ship.glb`                                 | `fair-ship`                                                                         |
| `popcorn_cart.glb`                                | `fair-cart-popcorn`                                                                 |
| `roller_coaster.glb`                              | `fair-coaster-track`                                                                |
| `side_stalls.glb`                                 | `fair-stall-red`, `fair-stall-blue`, `fair-stall-yellow`                            |
| `teddy_bears.glb`                                 | `fair-bear-brown`, `fair-bear-white`                                                |
| `ticket_booth.glb`                                | `fair-ticket-booth`                                                                 |
| `ticket_booth_striped.glb`                        | `fair-booth-striped`                                                                |
| `wip_cgma_merry-go-round_carousel.glb`            | `fair-carousel-garden`, `fair-carousel-top`, `fair-horse-white`, `fair-horse-black` |

Yalnız bu paketi pişirmek için: `node scripts/bake-models.mjs --pack sketchfab-lunapark` (yaklaşık 10 sn; atıf listesini ve ölçüleri yazmaz, sonunda tam `npm run models:bake` gerekir). Hız treninin yolu bu paketten ölçülür: ray satırı değişirse `node scripts/trace-coaster.mjs` yeniden çalıştırılır.
